import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import {
  type AdminSnapshotDetail,
  adminSnapshotDetailSchema,
  adminSnapshotSchema,
  changesListResponseSchema,
  changesResponseSchema,
  publishResponseSchema,
  visaExportResponseSchema,
} from "@iran-pass/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance, InjectOptions } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";
import { sessions, snapshots, users } from "../src/db/schema";
import { seedCountries } from "../src/db/seed";
import { findUser, logIn, saveAdmin } from "../src/services/auth";
import { hashPassword, verifyPassword } from "../src/services/passwords";
import { buildCsv } from "./csv-fixture";
import { createTestDatabase } from "./test-database";

const ORIGIN = "http://localhost:5173";
const EMAIL = "admin@example.com";
// Made up for these tests. They only exist in the temporary test database.
const PASSWORD = "correct horse battery staple";
const TOKEN = "test-sync-token-that-is-long-enough";

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let app: FastifyInstance;
let server: Server;
let cookie = "";

// What the fake sources and the fake hosting service answer.
let primaryCsv = buildCsv();
let secondaryCsv = buildCsv();
let webhookStatus = 200;
const webhookCalls: (string | undefined)[] = [];

beforeAll(async () => {
  testDb = await createTestDatabase();
  await seedCountries(testDb.db);
  await saveAdmin(testDb.db, EMAIL, PASSWORD);

  server = createServer((request, response) => {
    if (request.url === "/hook") {
      webhookCalls.push(request.headers.authorization);
      response.writeHead(webhookStatus).end();
    } else {
      response.end(request.url === "/a.csv" ? primaryCsv : secondaryCsv);
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  app = await buildApp(
    loadConfig({
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      DATABASE_URL: testDb.url,
      WEB_ORIGIN: ORIGIN,
      SYNC_TOKEN: TOKEN,
      PRIMARY_SOURCE_CSV_URL: `${base}/a.csv`,
      SECONDARY_SOURCE_CSV_URL: `${base}/b.csv`,
      REBUILD_WEBHOOK_URL: `${base}/hook`,
      REBUILD_WEBHOOK_TOKEN: "hook-token",
    }),
  );
});

afterAll(async () => {
  await app?.close();
  server?.close();
  await testDb?.drop();
});

// Each request comes from its own address, so that only the rate limit test reaches a limit.
let address = 0;
const send = (options: InjectOptions) =>
  app.inject({ remoteAddress: `10.0.0.${++address % 250}`, ...options });

const sync = (authorization = `Bearer ${TOKEN}`) =>
  send({ method: "POST", url: "/api/internal/sync", headers: { authorization } });

function admin(method: "GET" | "POST" | "PATCH", path: string, payload?: object) {
  return send({
    method,
    url: `/api/admin${path}`,
    headers: { cookie, origin: ORIGIN },
    ...(payload ? { payload } : {}),
  });
}

async function getDetail(id: number): Promise<AdminSnapshotDetail> {
  return adminSnapshotDetailSchema.parse((await admin("GET", `/snapshots/${id}`)).json());
}

function findEntry(detail: AdminSnapshotDetail, iso2: string) {
  const entry = detail.entries.find((candidate) => candidate.iso2 === iso2);
  if (!entry) throw new Error(`No entry for ${iso2}`);
  return entry;
}

async function editEntry(id: number, iso2: string, changes: object) {
  const entry = findEntry(await getDetail(id), iso2);
  const { status, maxStayDays, notesFa, notesEn, sourceUrl } = entry;
  return admin("PATCH", `/entries/${entry.id}`, {
    status,
    maxStayDays,
    notesFa,
    notesEn,
    sourceUrl,
    verified: false,
    ...changes,
  });
}

const verified = { verified: true, sourceUrl: "https://example.com/official" };

describe("passwords", () => {
  it("accepts only the right password, and stores different hashes for the same one", async () => {
    const [first, second] = [await hashPassword(PASSWORD), await hashPassword(PASSWORD)];
    expect(first).not.toBe(second);
    expect(first).not.toContain(PASSWORD);
    expect(await verifyPassword(PASSWORD, first)).toBe(true);
    expect(await verifyPassword(`${PASSWORD}!`, first)).toBe(false);
    expect(await verifyPassword(PASSWORD, "something else")).toBe(false);
  });

  it("refuses weak passwords and never turns an agency into an admin", async () => {
    await expect(saveAdmin(testDb.db, "new@example.com", "short")).rejects.toThrow();
    await testDb.db
      .insert(users)
      .values({ email: "agency@example.com", passwordHash: "x", role: "AGENCY" });
    await expect(saveAdmin(testDb.db, "agency@example.com", PASSWORD)).rejects.toThrow(/non-admin/);
    expect(await logIn(testDb.db, "ADMIN", "agency@example.com", PASSWORD)).toBeNull();
  });
});

describe("logging in", () => {
  const login = (email: string, password: string, origin: string | undefined = ORIGIN) =>
    send({
      method: "POST",
      url: "/api/admin/login",
      headers: origin ? { origin } : {},
      payload: { email, password },
    });

  it.each([
    ["GET", "/me"],
    ["GET", "/snapshots"],
    ["GET", "/snapshots/1"],
    ["PATCH", "/snapshots/1"],
    ["PATCH", "/entries/1"],
    ["POST", "/snapshots/1/publish"],
    ["POST", "/snapshots/1/discard"],
    ["POST", "/rebuild"],
  ] as const)("is required for %s %s", async (method, path) => {
    const response = await admin(method, path, method === "GET" ? undefined : {});
    expect(response.statusCode).toBe(401);
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const wrong = await login(EMAIL, "wrong password");
    const unknown = await login("nobody@example.com", PASSWORD);
    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(wrong.body).toBe(unknown.body);
    expect(wrong.headers["set-cookie"]).toBeUndefined();
  });

  it("refuses other origins, and requests without one", async () => {
    expect((await login(EMAIL, PASSWORD, "https://evil.example")).statusCode).toBe(403);
    const missing = await send({
      method: "POST",
      url: "/api/admin/login",
      payload: { email: EMAIL, password: PASSWORD },
    });
    expect(missing.statusCode).toBe(403);
  });

  it("sets a cookie that scripts cannot read, and stores only its hash", async () => {
    const response = await login(` ${EMAIL.toUpperCase()} `, PASSWORD);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ id: expect.any(Number), email: EMAIL });
    const header = String(response.headers["set-cookie"]);
    expect(header).toMatch(/HttpOnly/);
    expect(header).toMatch(/SameSite=Strict/);
    expect(header).toMatch(/Path=\//);

    cookie = header.split(";")[0] ?? "";
    const [stored] = await testDb.db.select().from(sessions);
    expect(stored?.tokenHash).toBeTruthy();
    expect(cookie).not.toContain(stored?.tokenHash);
    expect((await admin("GET", "/me")).json().email).toBe(EMAIL);
  });

  it("uses a secure, host-only cookie when the site uses https", async () => {
    const secureApp = await buildApp(
      loadConfig({
        NODE_ENV: "test",
        LOG_LEVEL: "silent",
        DATABASE_URL: testDb.url,
        WEB_ORIGIN: "https://example.com/",
      }),
    );
    try {
      const response = await secureApp.inject({
        method: "POST",
        url: "/api/admin/login",
        headers: { origin: "https://example.com" },
        payload: { email: EMAIL, password: PASSWORD },
      });
      expect(String(response.headers["set-cookie"])).toMatch(/^__Host-admin=.*; Secure/);
      // There is no sync endpoint without a token.
      const missing = await secureApp.inject({ method: "POST", url: "/api/internal/sync" });
      expect(missing.statusCode).toBe(404);
    } finally {
      await secureApp.close();
    }
  });

  it("ends sessions when they expire, at logout and after a password change", async () => {
    const start = new Date();
    const expiring = await logIn(testDb.db, "ADMIN", EMAIL, PASSWORD, start);
    const later = new Date(start.getTime() + 12 * 60 * 60 * 1000 + 1);
    expect(await findUser(testDb.db, "ADMIN", expiring!.token)).toMatchObject({ email: EMAIL });
    expect(await findUser(testDb.db, "ADMIN", expiring!.token, later)).toBeNull();

    const saved = cookie;
    cookie = String((await login(EMAIL, PASSWORD)).headers["set-cookie"]).split(";")[0] ?? "";
    expect((await admin("POST", "/logout")).statusCode).toBe(204);
    expect((await admin("GET", "/me")).statusCode).toBe(401);

    cookie = saved;
    expect(await saveAdmin(testDb.db, EMAIL, PASSWORD)).toBe("updated");
    expect((await admin("GET", "/me")).statusCode).toBe(401);
    cookie = String((await login(EMAIL, PASSWORD)).headers["set-cookie"]).split(";")[0] ?? "";
    expect((await admin("GET", "/me")).statusCode).toBe(200);
  });

  it("limits attempts", async () => {
    const attempt = () =>
      send({
        method: "POST",
        url: "/api/admin/login",
        remoteAddress: "10.9.9.9",
        headers: { origin: ORIGIN },
        // Invalid, so this test does not have to wait for slow password checks.
        payload: {},
      });
    for (let count = 0; count < 5; count++) expect((await attempt()).statusCode).toBe(400);
    expect((await attempt()).statusCode).toBe(429);
  });
});

describe("the monthly sync", () => {
  it.each(["", "Bearer wrong", TOKEN])("refuses the token %j", async (authorization) => {
    expect((await sync(authorization)).statusCode).toBe(401);
    expect(await testDb.db.$count(snapshots)).toBe(0);
  });

  it("creates no draft if a source is broken", async () => {
    secondaryCsv = "not a csv";
    const response = await sync();
    secondaryCsv = buildCsv();
    expect(response.statusCode).toBe(502);
    expect(response.body).not.toContain("127.0.0.1");
    expect(await testDb.db.$count(snapshots, eq(snapshots.status, "PUBLISHED"))).toBe(0);
  });
});

describe("the whole monthly flow", () => {
  let firstId: number;
  let secondId: number;

  it("creates one draft per month, even if it runs twice at once, and publishes nothing", async () => {
    await testDb.db.delete(snapshots);
    const results = await Promise.all([sync(), sync()]);
    expect(results.map(({ statusCode }) => statusCode).sort()).toEqual([200, 201]);
    const [a, b] = results.map((response) => response.json());
    expect(a.snapshotId).toBe(b.snapshotId);
    firstId = a.snapshotId;

    const list = z.array(adminSnapshotSchema).parse((await admin("GET", "/snapshots")).json());
    expect(list.map(({ id, status }) => [id, status])).toEqual([[firstId, "DRAFT"]]);
    expect((await send({ url: "/api/visa/current" })).statusCode).toBe(404);
  });

  it("publishes the first snapshot, which has no changes page", async () => {
    const response = await admin("POST", `/snapshots/${firstId}/publish`);
    expect(publishResponseSchema.parse(response.json()).rebuild).toBe("triggered");
    expect(webhookCalls).toEqual(["Bearer hook-token"]);

    expect((await send({ url: "/api/visa/current" })).json().countries).toHaveLength(198);
    const changes = await send({ url: "/api/changes" });
    expect(changes.json().changes).toEqual([]);
    expect(changes.headers["cache-control"]).toBe("no-store");
  });

  it("shows a changed source as a draft, before and after, and not on the site", async () => {
    primaryCsv = buildCsv({ AM: "90", AL: "e-visa" });
    secondaryCsv = buildCsv({ AM: "90", AL: "e-visa", AD: "visa on arrival" });
    secondId = (await sync()).json().snapshotId;
    const detail = await getDetail(secondId);

    expect(detail.base?.id).toBe(firstId);
    expect(detail.entries.filter(({ isChanged }) => isChanged).map(({ iso2 }) => iso2)).toEqual([
      "AL",
      "AM",
    ]);
    expect(findEntry(detail, "AM")).toMatchObject({
      before: { status: "VISA_REQUIRED", maxStayDays: null },
      status: "VISA_FREE",
      maxStayDays: 90,
      needsReview: true,
    });
    expect(findEntry(detail, "AD")).toMatchObject({
      isChanged: false,
      hasConflict: true,
      sourceA: "visa required",
      sourceB: "visa on arrival",
      needsReview: true,
    });
    expect((await send({ url: "/api/visa/AM" })).json().country.status).toBe("VISA_REQUIRED");
  });

  it("refuses to publish until every change and disagreement is checked", async () => {
    const publish = () => admin("POST", `/snapshots/${secondId}/publish`);
    expect((await publish()).json()).toMatchObject({ statusCode: 409, code: "NEEDS_REVIEW" });

    const noSource = await editEntry(secondId, "AM", { verified: true, sourceUrl: null });
    expect(noSource.statusCode).toBe(400);
    expect((await editEntry(secondId, "AM", verified)).statusCode).toBe(204);
    expect((await editEntry(secondId, "AL", verified)).statusCode).toBe(204);
    expect((await publish()).json().code).toBe("NEEDS_REVIEW");
    expect((await editEntry(secondId, "AD", verified)).statusCode).toBe(204);

    // Any later edit needs a new check.
    await editEntry(secondId, "AM", { maxStayDays: 60, verified: false });
    expect(findEntry(await getDetail(secondId), "AM").verifiedAt).toBeNull();
    expect((await publish()).json().code).toBe("NEEDS_REVIEW");
    expect((await send({ url: "/api/visa/AM" })).json().country.status).toBe("VISA_REQUIRED");
  });

  it.each([
    { status: "FREE" },
    { maxStayDays: 0 },
    { maxStayDays: 1.5 },
    { sourceUrl: "javascript:alert(1)" },
    { sourceUrl: "" },
    { notesEn: "x".repeat(5001) },
  ])("rejects invalid input: %j", async (changes) => {
    expect((await editEntry(secondId, "AM", changes)).statusCode).toBe(400);
  });

  it("publishes a checked draft, and shows the changes in both languages", async () => {
    await editEntry(secondId, "AM", {
      ...verified,
      maxStayDays: 60,
      notesFa: " یادداشت ",
      notesEn: "  ",
    });
    const summary = { summaryFa: "خلاصه", summaryEn: null };
    expect((await admin("PATCH", `/snapshots/${secondId}`, summary)).statusCode).toBe(204);
    webhookStatus = 500;
    const response = await admin("POST", `/snapshots/${secondId}/publish`);
    // The data stays published if only the rebuild fails.
    expect(publishResponseSchema.parse(response.json()).rebuild).toBe("failed");
    webhookStatus = 200;
    expect((await admin("POST", "/rebuild")).json()).toEqual({ rebuild: "triggered" });

    const english = (await send({ url: "/api/visa/AM?lang=en" })).json().country;
    expect(english).toMatchObject({ status: "VISA_FREE", maxStayDays: 60, notes: null });
    expect(english.sourceUrl).toBe(verified.sourceUrl);

    const list = changesListResponseSchema.parse(
      (await send({ url: "/api/changes?lang=en" })).json(),
    );
    expect(list.changes).toHaveLength(1);
    const slug = list.changes[0]!.slug;
    const page = await send({ url: `/api/changes/${slug}?lang=en` });
    const body = changesResponseSchema.parse(page.json());
    expect(body.summary).toBeNull();
    expect(page.body).not.toMatch(/\p{Script=Arabic}/u);
    expect(body.items.map(({ iso2, after }) => [iso2, after?.status])).toEqual([
      ["AL", "E_VISA"],
      ["AM", "VISA_FREE"],
    ]);

    // Either calendar finds the same page.
    const persian = changesResponseSchema.parse(
      (await send({ url: `/api/changes/${slug}?lang=fa` })).json(),
    );
    expect(persian.summary).toBe("خلاصه");
    expect(persian.slug).not.toBe(slug);
    const samePage = await send({ url: `/api/changes/${persian.slug}?lang=en` });
    expect(samePage.json().slug).toBe(slug);
  });

  it("gives a second publication in the same month its own pages", async () => {
    primaryCsv = buildCsv({ AM: "90", AL: "90" });
    secondaryCsv = primaryCsv;
    const thirdId = (await sync()).json().snapshotId;
    const detail = await getDetail(thirdId);
    // The admin's 60 days stay, because the source still says 90. Only AL really changed.
    expect(detail.entries.filter(({ isChanged }) => isChanged).map(({ iso2 }) => iso2)).toEqual([
      "AL",
    ]);
    expect(findEntry(detail, "AM")).toMatchObject({ maxStayDays: 60, needsReview: false });
    await editEntry(thirdId, "AL", verified);
    expect((await admin("POST", `/snapshots/${thirdId}/publish`)).statusCode).toBe(200);

    const exported = visaExportResponseSchema.parse(
      (await send({ url: "/api/visa/export" })).json(),
    );
    const [newest, oldest] = exported.changes;
    expect(newest?.slugFa).toBe(`${oldest?.slugFa}-2`);
    expect(newest?.slugEn).toBe(`${oldest?.slugEn}-2`);
    const albania = exported.countries.find(({ iso2 }) => iso2 === "AL");
    expect(albania?.history.map(({ status }) => status)).toEqual([
      "VISA_REQUIRED",
      "E_VISA",
      "VISA_FREE",
    ]);
    expect((await send({ url: `/api/changes/${newest?.slugEn}` })).statusCode).toBe(200);
    expect((await send({ url: "/api/changes/1300-01" })).statusCode).toBe(404);
    expect((await send({ url: "/api/changes/2026-13" })).statusCode).toBe(400);
  });

  it("never changes published snapshots, and archives what they replace", async () => {
    const list = z.array(adminSnapshotSchema).parse((await admin("GET", "/snapshots")).json());
    expect(list.map(({ status }) => status)).toEqual(["PUBLISHED", "ARCHIVED", "ARCHIVED"]);

    const published = list[0]!.id;
    for (const response of [
      await editEntry(published, "AM", { status: "NO_ADMISSION" }),
      await admin("PATCH", `/snapshots/${published}`, { summaryFa: "x", summaryEn: "x" }),
      await admin("POST", `/snapshots/${published}/publish`),
      await admin("POST", `/snapshots/${published}/discard`),
    ]) {
      expect(response.json()).toMatchObject({ statusCode: 409, code: "NOT_A_DRAFT" });
    }
    expect((await admin("GET", "/snapshots/999999")).statusCode).toBe(404);
    expect((await admin("PATCH", "/entries/999999", {})).statusCode).toBe(400);
  });

  it("refuses a draft that is older than the published data", async () => {
    const draftId = (await sync()).json().snapshotId;
    await testDb.db
      .update(snapshots)
      .set({ createdAt: new Date("2020-01-01T00:00:00Z") })
      .where(eq(snapshots.id, draftId));
    expect((await getDetail(draftId)).isOutdated).toBe(true);
    const response = await admin("POST", `/snapshots/${draftId}/publish`);
    expect(response.json().code).toBe("OUTDATED");

    // A discarded draft stays private, and a new one can be made for the same month.
    const before = (await send({ url: "/api/changes" })).json();
    expect((await admin("POST", `/snapshots/${draftId}/discard`)).statusCode).toBe(204);
    expect((await send({ url: "/api/changes" })).json()).toEqual(before);
    expect((await sync()).statusCode).toBe(201);
  });
});
