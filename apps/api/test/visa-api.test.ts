import {
  statsResponseSchema,
  visaExportResponseSchema,
  visaCountryResponseSchema,
  visaCurrentResponseSchema,
} from "@iran-pass/shared";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";
import { countries, snapshots, visaEntries } from "../src/db/schema";
import { seedCountries } from "../src/db/seed";
import { parsePassportIndexCsv } from "../src/services/passport-index";
import { createDraftSnapshot, publishFirstSnapshot } from "../src/services/snapshots";
import { buildCsv } from "./csv-fixture";
import { createTestDatabase } from "./test-database";

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let app: FastifyInstance;

beforeAll(async () => {
  testDb = await createTestDatabase();
  app = await buildApp(
    loadConfig({ NODE_ENV: "test", LOG_LEVEL: "silent", DATABASE_URL: testDb.url }),
  );
});

afterAll(async () => {
  await app?.close();
  await testDb?.drop();
});

const get = (url: string, headers: Record<string, string> = {}) => app.inject({ url, headers });

describe("before anything is published", () => {
  it("refuses to import before the countries are seeded", async () => {
    const entries = parsePassportIndexCsv(buildCsv());
    await expect(createDraftSnapshot(testDb.db, entries)).rejects.toThrow(/run the seed/);
    expect(await testDb.db.$count(snapshots)).toBe(0);
  });

  it("can seed again without resetting admin settings", async () => {
    await seedCountries(testDb.db);
    await testDb.db
      .update(countries)
      .set({ tier: "A", maxSponsorSlots: 5, nameEn: "Old name" })
      .where(eq(countries.iso2, "CA"));
    await seedCountries(testDb.db);

    expect(await testDb.db.$count(countries)).toBe(250);
    const [canada] = await testDb.db.select().from(countries).where(eq(countries.iso2, "CA"));
    expect(canada).toMatchObject({ tier: "A", maxSponsorSlots: 5, nameEn: "Canada" });
  });

  it.each(["/api/visa/current", "/api/visa/export", "/api/visa/AM", "/api/stats"])(
    "returns an uncacheable 404 from %s, even with a draft",
    async (url) => {
      await createDraftSnapshot(testDb.db, parsePassportIndexCsv(buildCsv()));
      const response = await get(url);
      expect(response.statusCode).toBe(404);
      expect(response.headers["cache-control"]).toBe("no-store");
    },
  );

  it("saves imports as drafts with the raw source value", async () => {
    const drafts = await testDb.db.select().from(snapshots);
    expect(drafts).toHaveLength(4);
    for (const draft of drafts) {
      expect(draft).toMatchObject({ status: "DRAFT", publishedAt: null, publishedBy: null });
      expect(await testDb.db.$count(visaEntries, eq(visaEntries.snapshotId, draft.id))).toBe(198);
    }
    const [entry] = await testDb.db.select().from(visaEntries).limit(1);
    expect(entry).toMatchObject({ sourceA: "visa required", sourceB: null, hasConflict: false });
  });

  it("refuses to publish a snapshot that is missing or empty", async () => {
    await expect(publishFirstSnapshot(testDb.db, 999_999)).rejects.toThrow(/does not exist/);

    const [empty] = await testDb.db
      .insert(snapshots)
      .values({ periodJalali: "1405-09", periodGregorian: "2026-12" })
      .returning();
    await expect(publishFirstSnapshot(testDb.db, empty!.id)).rejects.toThrow(/no entries/);
  });
});

describe("after the first snapshot is published", () => {
  const publishedAt = new Date("2026-12-01T09:00:00.000Z");
  let snapshotId: number;

  beforeAll(async () => {
    await seedCountries(testDb.db);
    const entries = parsePassportIndexCsv(
      buildCsv({ AM: "90", AL: "e-visa", AE: "visa on arrival", AU: "covid ban" }),
    );
    const draft = await createDraftSnapshot(testDb.db, entries, null, publishedAt);
    expect(draft.changes).toBeNull();
    snapshotId = draft.snapshotId;

    const updateEntry = (iso2: string, values: Partial<typeof visaEntries.$inferInsert>) =>
      testDb.db
        .update(visaEntries)
        .set(values)
        .where(and(eq(visaEntries.snapshotId, snapshotId), eq(visaEntries.countryIso2, iso2)));
    await updateEntry("AM", {
      notesFa: "یادداشت ارمنستان",
      notesEn: "Armenia note",
      sourceUrl: "https://www.mfa.am/en/visa",
      verifiedAt: publishedAt,
    });
    await updateEntry("AL", { notesFa: "فقط فارسی", notesEn: "  " });

    await publishFirstSnapshot(testDb.db, snapshotId, publishedAt);
  });

  const snapshot = {
    periodJalali: "1405-09",
    periodGregorian: "2026-12",
    publishedAt: publishedAt.toISOString(),
  };

  it("refuses to publish another snapshot", async () => {
    const later = await createDraftSnapshot(testDb.db, parsePassportIndexCsv(buildCsv()));
    await expect(publishFirstSnapshot(testDb.db, later.snapshotId)).rejects.toThrow(
      /already published/,
    );
  });

  it("compares a new import with the published snapshot without publishing it", async () => {
    const next = parsePassportIndexCsv(
      buildCsv({ AM: "30", AL: "e-visa", AE: "visa on arrival", AU: "covid ban" }),
    );
    const { changes } = await createDraftSnapshot(testDb.db, next);
    expect(changes).toEqual([
      {
        type: "changed",
        countryIso2: "AM",
        before: { status: "VISA_FREE", maxStayDays: 90 },
        after: { status: "VISA_FREE", maxStayDays: 30 },
      },
    ]);
    expect((await get("/api/visa/AM")).json().country.maxStayDays).toBe(90);
  });

  it("lists every published country in Persian by default", async () => {
    const response = await get("/api/visa/current");
    expect(response.statusCode).toBe(200);

    const body = visaCurrentResponseSchema.parse(response.json());
    expect(body).toMatchObject({ lang: "fa", snapshot });
    expect(body.countries).toHaveLength(198);
    expect(body.countries.some(({ iso2 }) => iso2 === "IR")).toBe(false);
    expect(body.countries.find(({ iso2 }) => iso2 === "AM")).toEqual({
      iso2: "AM",
      iso3: "ARM",
      isoNumeric: "051",
      slug: "armenia",
      name: "ارمنستان",
      status: "VISA_FREE",
      maxStayDays: 90,
      notes: "یادداشت ارمنستان",
    });
  });

  it("never shows Persian text in English responses", async () => {
    const response = await get("/api/visa/current?lang=en");
    const body = visaCurrentResponseSchema.parse(response.json());
    expect(response.body).not.toMatch(/\p{Script=Arabic}/u);
    expect(body.countries.find(({ iso2 }) => iso2 === "AM")?.notes).toBe("Armenia note");
    expect(body.countries.find(({ iso2 }) => iso2 === "AL")?.notes).toBeNull();

    const detail = await get("/api/visa/AL?lang=en");
    expect(detail.json().country).toMatchObject({ name: "Albania", notes: null });
  });

  it.each([
    ["/api/visa/current", "public, max-age=3600"],
    ["/api/stats", "public, max-age=3600"],
    // It includes sponsors, which must be able to disappear at once.
    ["/api/visa/AM", "no-cache"],
  ])("caches %s with %s and supports revalidation", async (url, cacheControl) => {
    const first = await get(url);
    expect(first.headers["cache-control"]).toBe(cacheControl);
    const etag = first.headers.etag as string;
    expect(etag).toBeTruthy();

    const second = await get(url, { "if-none-match": etag });
    expect(second.statusCode).toBe(304);
    expect(second.body).toBe("");
    expect(second.headers["cache-control"]).toBe(cacheControl);

    const english = await get(`${url}?lang=en`, { "if-none-match": etag });
    expect(english.statusCode).toBe(200);
  });

  it("returns one country with its source, without internal review fields", async () => {
    const response = await get("/api/visa/am?lang=en");
    const { country } = visaCountryResponseSchema.parse(response.json());
    expect(country).toMatchObject({
      iso2: "AM",
      sourceUrl: "https://www.mfa.am/en/visa",
      verifiedAt: publishedAt.toISOString(),
    });
    expect(response.json().country).not.toHaveProperty("sourceA");
    expect(response.json().country).not.toHaveProperty("hasConflict");
  });

  it("exports the whole published snapshot in both languages", async () => {
    const response = await get("/api/visa/export");
    expect(response.headers["cache-control"]).toBe("no-cache");
    const body = visaExportResponseSchema.parse(response.json());
    expect(body.snapshot).toEqual(snapshot);
    expect(body.countries).toHaveLength(198);
    expect(body.countries.some(({ iso2 }) => iso2 === "IR")).toBe(false);
    // Drafts already exist with a different maximum stay for Armenia. They must not show up.
    expect(response.json().countries.find(({ iso2 }: { iso2: string }) => iso2 === "AM")).toEqual({
      iso2: "AM",
      iso3: "ARM",
      isoNumeric: "051",
      slug: "armenia",
      nameFa: "ارمنستان",
      nameEn: "Armenia",
      status: "VISA_FREE",
      maxStayDays: 90,
      notesFa: "یادداشت ارمنستان",
      notesEn: "Armenia note",
      sourceUrl: "https://www.mfa.am/en/visa",
      verifiedAt: publishedAt.toISOString(),
      history: [{ ...snapshot, status: "VISA_FREE", maxStayDays: 90 }],
    });
    expect(body.countries.find(({ iso2 }) => iso2 === "AL")).toMatchObject({
      notesFa: "فقط فارسی",
      notesEn: null,
    });
  });

  it("returns UNKNOWN for a territory the snapshot does not cover", async () => {
    const response = await get("/api/visa/XK?lang=en");
    const { country } = visaCountryResponseSchema.parse(response.json());
    expect(country).toMatchObject({
      name: "Kosovo",
      isoNumeric: null,
      status: "UNKNOWN",
      maxStayDays: null,
    });
  });

  it.each(["ZZ", "IR"])("returns 404 for %s", async (iso2) => {
    expect((await get(`/api/visa/${iso2}`)).statusCode).toBe(404);
  });

  it.each([
    "/api/visa/current?lang=de",
    "/api/visa/current?lang=",
    "/api/visa/current?lang=fa&lang=en",
    "/api/visa/AM?lang=de",
    "/api/visa/ARM",
    "/api/visa/1",
    "/api/stats?lang=de",
  ])("rejects invalid input: %s", async (url) => {
    const response = await get(url);
    expect(response.statusCode).toBe(400);
    expect(response.headers["cache-control"]).toBeUndefined();
  });

  it("counts every status", async () => {
    const body = statsResponseSchema.parse((await get("/api/stats?lang=en")).json());
    expect(body).toEqual({
      lang: "en",
      snapshot,
      total: 198,
      counts: {
        VISA_FREE: 1,
        VISA_ON_ARRIVAL: 1,
        E_VISA: 1,
        ETA: 0,
        VISA_REQUIRED: 194,
        NO_ADMISSION: 0,
        UNKNOWN: 1,
      },
    });
  });
});

describe("after more snapshots are published", () => {
  const AM = "AM";

  async function addSnapshot(
    month: number,
    status: "PUBLISHED" | "ARCHIVED",
    entry: Pick<typeof visaEntries.$inferInsert, "status" | "maxStayDays">,
  ) {
    const period = `2027-${String(month).padStart(2, "0")}`;
    const [added] = await testDb.db
      .insert(snapshots)
      .values({
        periodJalali: `1405-${String(month + 9).padStart(2, "0")}`,
        periodGregorian: period,
        status,
        publishedAt: new Date(`${period}-01T09:00:00.000Z`),
      })
      .returning();
    await testDb.db
      .insert(visaEntries)
      .values({ snapshotId: added!.id, countryIso2: AM, ...entry });
  }

  it("exports only real changes, including those in archived snapshots", async () => {
    await addSnapshot(1, "ARCHIVED", { status: "VISA_FREE", maxStayDays: 90 });
    await addSnapshot(2, "ARCHIVED", { status: "VISA_FREE", maxStayDays: 30 });
    await addSnapshot(3, "PUBLISHED", { status: "E_VISA", maxStayDays: null });

    const body = visaExportResponseSchema.parse((await get("/api/visa/export")).json());
    expect(body.snapshot.periodGregorian).toBe("2027-03");
    const armenia = body.countries.find(({ iso2 }) => iso2 === AM);
    expect(armenia?.status).toBe("E_VISA");
    expect(
      armenia?.history.map(({ periodGregorian, status, maxStayDays }) => [
        periodGregorian,
        status,
        maxStayDays,
      ]),
    ).toEqual([
      ["2026-12", "VISA_FREE", 90],
      ["2027-02", "VISA_FREE", 30],
      ["2027-03", "E_VISA", null],
    ]);
  });
});

it("hides database errors from clients", async () => {
  // Port 1 refuses connections.
  const broken = await buildApp(
    loadConfig({
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      DATABASE_URL: "postgresql://user:secret@127.0.0.1:1/none",
    }),
  );
  try {
    const response = await broken.inject({ url: "/api/visa/current" });
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      statusCode: 500,
      error: "Internal Server Error",
      message: "Internal Server Error",
    });
    expect(response.headers["cache-control"]).toBeUndefined();
  } finally {
    await broken.close();
  }
});
