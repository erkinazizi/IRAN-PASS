import {
  adminAgencySchema,
  adminPaymentSchema,
  adminReportSchema,
  adminSponsorSettingsSchema,
  adminSponsorshipSchema,
  agencyPaymentSchema,
  agencySchema,
  agencyStatsResponseSchema,
  MAX_DOCUMENT_BYTES,
  MAX_OPEN_ORDERS,
  orderResponseSchema,
  PAYMENT_DUE_HOURS,
  pricesResponseSchema,
  slotsResponseSchema,
  sponsorCountrySchema,
  visaCountryResponseSchema,
} from "@iran-pass/shared";
import { and, eq, ne, sql } from "drizzle-orm";
import type { FastifyInstance, InjectOptions } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";
import {
  agencies,
  agencyReports,
  countries,
  dailySalts,
  files,
  payments,
  snapshots,
  sponsorEvents,
  sponsorships,
  users,
  visaEntries,
} from "../src/db/schema";
import { seedCountries } from "../src/db/seed";
import { runDailySponsorships } from "../src/jobs/daily-sponsorships";
import { registerAgency, replaceAgencyFile } from "../src/services/agencies";
import { saveAdmin } from "../src/services/auth";
import { addDays, addMonths, getTehranDay } from "../src/services/dates";
import { detectType } from "../src/services/files";
import type { Mail } from "../src/services/mailer";
import { createOrder, saveReceipt, settlePayment } from "../src/services/orders";
import {
  DEFAULT_GATEWAYS,
  type PaymentGateway,
  type PaymentResult,
} from "../src/services/payments/gateway";
import { getSlotState } from "../src/services/slots";
import { saveClick, saveImpressions } from "../src/services/tracking";
import { startMailServer } from "./mail-server";
import { createTestDatabase } from "./test-database";

const ORIGIN = "http://localhost:5173";
// Made up for these tests. They only exist in the temporary test database.
const PASSWORD = "correct horse battery staple";
const TOKEN = "test-cron-token-that-is-long-enough";
const CHROME = "Mozilla/5.0 (Macintosh) Chrome/140.0";
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("logo"),
]);
const PDF = Buffer.from("%PDF-1.7 license");

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let app: FastifyInstance;
let smtp: Awaited<ReturnType<typeof startMailServer>>;
let adminCookie = "";
let snapshotId = 0;

/** A stand-in for a real payment service. */
let callbackResult: PaymentResult | null = null;
let startFails = false;
const testGateway: PaymentGateway = {
  id: "test-gateway",
  getCurrencies: async () => ["USDT"],
  start: async ({ id }) => {
    if (startFails) throw new Error("The payment service is down");
    return { redirectUrl: `https://pay.example.com/${id}`, gatewayRef: `ref-${id}` };
  },
  verifyCallback: async () => callbackResult,
};

beforeAll(async () => {
  testDb = await createTestDatabase();
  await seedCountries(testDb.db);
  await saveAdmin(testDb.db, "admin@example.com", PASSWORD);
  const [snapshot] = await testDb.db
    .insert(snapshots)
    .values({
      periodJalali: "1405-09",
      periodGregorian: "2026-12",
      status: "PUBLISHED",
      publishedAt: new Date(),
    })
    .returning();
  snapshotId = snapshot!.id;
  await testDb.db.insert(visaEntries).values([
    { snapshotId, countryIso2: "CA", status: "VISA_REQUIRED" },
    { snapshotId, countryIso2: "CN", status: "VISA_REQUIRED" },
    { snapshotId, countryIso2: "SG", status: "E_VISA" },
    { snapshotId, countryIso2: "LK", status: "ETA" },
    { snapshotId, countryIso2: "GE", status: "VISA_FREE" },
    { snapshotId, countryIso2: "OM", status: "VISA_ON_ARRIVAL" },
    { snapshotId, countryIso2: "LY", status: "NO_ADMISSION" },
  ]);

  smtp = await startMailServer();
  app = await buildApp(
    loadConfig({
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      DATABASE_URL: testDb.url,
      WEB_ORIGIN: ORIGIN,
      SYNC_TOKEN: TOKEN,
      SMTP_URL: smtp.url,
      MAIL_FROM: "IRAN-PASS <noreply@example.com>",
      // These tests register more agencies than one real day allows.
      MAX_DAILY_SIGNUPS: "100000",
    }),
    undefined,
    [...DEFAULT_GATEWAYS, testGateway],
  );

  const login = await send({
    method: "POST",
    url: "/api/admin/login",
    headers: { origin: ORIGIN },
    payload: { email: "admin@example.com", password: PASSWORD },
  });
  adminCookie = toCookie(login.headers["set-cookie"]);
  expect((await setPrices()).statusCode).toBe(204);
  expect(
    (
      await admin("PUT", "/sponsor-settings/instructions", {
        currency: "IRR",
        textFa: "به کارت آزمایشی واریز کنید",
        textEn: "Pay to the test card",
      })
    ).statusCode,
  ).toBe(204);
});

afterAll(async () => {
  await app?.close();
  smtp?.close();
  await testDb?.drop();
});

beforeEach(async () => {
  smtp.emails.length = 0;
  callbackResult = null;
  startFails = false;
  // Every test starts with empty slots.
  await testDb.db.delete(sponsorEvents);
  await testDb.db.delete(sponsorships);
  await testDb.db.delete(payments);
  await testDb.db.delete(agencyReports);
});

// Each request comes from its own address, so that only the rate limit test reaches a limit.
let address = 0;
const send = (options: InjectOptions) => {
  address += 1;
  return app.inject({
    remoteAddress: `10.0.${Math.floor(address / 250)}.${address % 250}`,
    ...options,
  });
};

const toCookie = (header: string | string[] | undefined) =>
  String(Array.isArray(header) ? header[0] : header).split(";")[0] ?? "";

type Method = "GET" | "POST" | "PUT" | "PATCH";

const call = (base: string, cookie: string, method: Method, path: string, payload?: object) =>
  send({
    method,
    url: `${base}${path}`,
    headers: { cookie, origin: ORIGIN },
    ...(payload ? { payload } : {}),
  });

const admin = (method: Method, path: string, payload?: object) =>
  call("/api/admin", adminCookie, method, path, payload);

const PRICE = 1000;
function setPrices() {
  const prices = (["A", "B", "C"] as const).flatMap((tier) =>
    [true, false].flatMap((isFeatured) =>
      ([1, 12] as const).flatMap((months) =>
        (["IRR", "USDT"] as const).map((currency) => ({
          tier,
          isFeatured,
          months,
          currency,
          amount: PRICE * months * (isFeatured ? 2 : 1) * (tier === "A" ? 10 : 1),
        })),
      ),
    ),
  );
  return admin("PUT", "/sponsor-settings/prices", { prices });
}

const PROFILE = {
  nameFa: "آژانس آزمایشی",
  nameEn: "Test Agency",
  websiteUrl: "https://agency.example.com/visa?ref=1",
  phone: "123",
  telegram: "",
  instagram: null,
  city: "تهران",
  licenseNumber: "L-1",
  descriptionFa: "توضیح فارسی",
  descriptionEn: null,
  languages: ["fa", "en"],
  locale: "fa",
};

let agencyNumber = 0;

async function register(locale: "fa" | "en" = "fa") {
  agencyNumber += 1;
  const email = `agency${agencyNumber}@example.com`;
  const response = await send({
    method: "POST",
    url: "/api/agency/register",
    headers: { origin: ORIGIN },
    payload: { email, password: PASSWORD, locale, nameFa: "آژانس", nameEn: "Agency" },
  });
  expect(response.statusCode).toBe(201);
  const cookie = toCookie(response.headers["set-cookie"]);
  const request = (method: Method, path: string, payload?: object) =>
    call("/api/agency", cookie, method, path, payload);
  const upload = (path: string, payload: Buffer, type = "application/pdf") =>
    send({
      method: "POST",
      url: `/api/agency${path}`,
      headers: { cookie, origin: ORIGIN, "content-type": type },
      payload,
    });
  const { id } = agencySchema.parse((await request("GET", "/me")).json());
  return { id, email, cookie, request, upload };
}

type TestAgency = Awaited<ReturnType<typeof register>>;

async function findAgency(id: number) {
  const list = z.array(adminAgencySchema).parse((await admin("GET", "/agencies")).json());
  const agency = list.find((candidate) => candidate.id === id);
  if (!agency) throw new Error(`No agency ${id}`);
  return agency;
}

async function verify(id: number) {
  const { revision } = await findAgency(id);
  return admin("POST", `/agencies/${id}/verify`, { revision });
}

async function registerVerified(locale: "fa" | "en" = "fa"): Promise<TestAgency> {
  const agency = await register(locale);
  expect((await agency.request("PUT", "/me", { ...PROFILE, locale })).statusCode).toBe(204);
  expect((await agency.upload("/documents", PDF)).statusCode).toBe(204);
  expect((await verify(agency.id)).statusCode).toBe(204);
  return agency;
}

const item = (countryIso2: string, position = 1, months = 1) => ({ countryIso2, position, months });

const order = (agency: TestAgency, items = [item("CA")], currency = "IRR") =>
  agency.request("POST", "/sponsorships", { items, currency });

async function buy(agency: TestAgency, items = [item("CA")]) {
  const { paymentId } = orderResponseSchema.parse((await order(agency, items)).json());
  expect(
    (await admin("POST", `/payments/${paymentId}/mark-paid`, { reference: "bank-1" })).statusCode,
  ).toBe(204);
  return paymentId;
}

async function getSponsors(iso2: string, lang = "fa") {
  const response = await send({ method: "GET", url: `/api/visa/${iso2}?lang=${lang}` });
  return visaCountryResponseSchema.parse(response.json()).country.sponsors;
}

async function getSlots(agency: TestAgency, country: string) {
  const response = await agency.request("GET", `/slots/available?country=${country}&lang=en`);
  return slotsResponseSchema.parse(response.json());
}

const findSponsorships = (paymentId: number) =>
  testDb.db.select().from(sponsorships).where(eq(sponsorships.paymentId, paymentId));

async function findPayment(id: number) {
  const [payment] = await testDb.db.select().from(payments).where(eq(payments.id, id));
  return payment!;
}

const job = (now: Date, sent: Mail[] | null = null) =>
  runDailySponsorships(
    testDb.db,
    {
      mailer: sent && { send: async (mail) => void sent.push(mail) },
      webOrigin: ORIGIN,
      logFailure: () => {},
    },
    now,
  );

describe("dates", () => {
  it("adds months without skipping short ones", () => {
    const add = (date: string, months: number) =>
      addMonths(new Date(date), months).toISOString().slice(0, 16);
    expect(add("2026-01-31T10:30:00Z", 1)).toBe("2026-02-28T10:30");
    expect(add("2028-01-31T10:30:00Z", 1)).toBe("2028-02-29T10:30");
    expect(add("2026-11-30T10:30:00Z", 3)).toBe("2027-02-28T10:30");
    expect(add("2026-12-01T10:30:00Z", 12)).toBe("2027-12-01T10:30");
  });

  it("uses the day in Tehran", () => {
    expect(getTehranDay(new Date("2026-12-01T20:29:00Z"))).toBe("2026-12-01");
    expect(getTehranDay(new Date("2026-12-01T20:31:00Z"))).toBe("2026-12-02");
  });
});

describe("slot state", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  const holder = {
    agencyId: 1,
    status: "ACTIVE",
    startsAt: now,
    endsAt: addDays(now, 10),
  } as const;
  const renewal = { ...holder, startsAt: holder.endsAt, endsAt: addDays(now, 20) };

  it.each([
    ["free", [], now],
    ["renewal", [holder], holder.endsAt],
    ["taken", [{ ...holder, agencyId: 2 }], holder.endsAt],
    ["taken", [holder, renewal], renewal.endsAt],
    ["taken", [renewal], renewal.endsAt],
    ["taken", [{ ...holder, status: "PENDING_PAYMENT" }], null],
    ["taken", [holder, { ...renewal, status: "PENDING_PAYMENT" }], null],
  ] as const)("is %s", (state, holders, availableFrom) => {
    expect(getSlotState(holders, 1, now)).toEqual({ state, availableFrom });
  });
});

describe("agency accounts", () => {
  it("registers, logs in and logs out, with its own session", async () => {
    const agency = await register("en");
    expect(agencySchema.parse((await agency.request("GET", "/me")).json())).toMatchObject({
      email: agency.email,
      locale: "en",
      status: "PENDING",
      websiteUrl: null,
    });

    // The two kinds of session never work for each other, even under the other cookie's name.
    const token = agency.cookie.split("=")[1];
    expect((await call("/api/admin", `admin=${token}`, "GET", "/me")).statusCode).toBe(401);
    const adminToken = adminCookie.split("=")[1];
    expect((await call("/api/agency", `agency=${adminToken}`, "GET", "/me")).statusCode).toBe(401);
    const asAdmin = { email: agency.email, password: PASSWORD };
    expect((await call("/api/admin", "", "POST", "/login", asAdmin)).statusCode).toBe(401);

    expect((await agency.request("POST", "/logout")).statusCode).toBe(204);
    expect((await agency.request("GET", "/me")).statusCode).toBe(401);
    const login = await call("/api/agency", "", "POST", "/login", asAdmin);
    expect(login.statusCode).toBe(200);
    expect(login.headers["set-cookie"]).toMatch(/HttpOnly; SameSite=Strict/);
  });

  it("rejects used emails, bad input, other origins and missing logins", async () => {
    const { email } = await register();
    const payload = { email, password: PASSWORD, locale: "fa", nameFa: "آژانس", nameEn: "Agency" };
    const attempt = (values: object, origin = ORIGIN) =>
      send({
        method: "POST",
        url: "/api/agency/register",
        headers: { origin },
        payload: { ...payload, ...values },
      });
    const taken = await attempt({ email: email.toUpperCase() });
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toMatchObject({ code: "EMAIL_TAKEN" });
    expect((await attempt({ email: "admin@example.com" })).statusCode).toBe(409);
    for (const values of [
      { email: "x" },
      { password: "short" },
      { nameEn: "آژانس" },
      { locale: "de" },
    ]) {
      expect((await attempt(values)).statusCode).toBe(400);
    }
    expect((await attempt({ email: "new@example.com" }, "https://evil.example")).statusCode).toBe(
      403,
    );
    for (const path of ["/me", "/payments", "/sponsorships", "/stats", "/slots/countries"]) {
      expect((await call("/api/agency", "", "GET", path)).statusCode).toBe(401);
    }
    for (const path of ["/agencies", "/payments", "/sponsorships", "/reports"]) {
      expect((await call("/api/admin", "", "GET", path)).statusCode).toBe(401);
    }
  });

  it("limits registrations", async () => {
    const statuses = [];
    for (let attempt = 0; attempt < 7; attempt += 1) {
      const response = await send({
        method: "POST",
        url: "/api/agency/register",
        remoteAddress: "10.9.9.9",
        headers: { origin: ORIGIN },
        payload: {},
      });
      statuses.push(response.statusCode);
    }
    expect(statuses).toEqual([400, 400, 400, 400, 400, 429, 429]);
  });

  it.each([
    { websiteUrl: "javascript:alert(1)" },
    { websiteUrl: "ftp://example.com" },
    { websiteUrl: "http://localhost/" },
    { descriptionEn: "متن فارسی" },
    { nameEn: "نام" },
    { languages: ["xx"] },
  ])("rejects the profile %o", async (values) => {
    const agency = await register();
    const response = await agency.request("PUT", "/me", { ...PROFILE, ...values });
    expect(response.statusCode).toBe(400);
  });
});

describe("limits for accounts that nobody has checked", () => {
  const signUp = (email: string, maxDailySignups: number, now: Date) =>
    registerAgency(
      testDb.db,
      { email, password: PASSWORD, locale: "fa", nameFa: "آژانس", nameEn: "Agency" },
      { maxDailySignups },
      now,
    );

  /** Bytes stored by agencies that are not verified, from every test so far. */
  const storedUnverified = async () => {
    const [row] = await testDb.db
      .select({ bytes: sql<number>`coalesce(sum(octet_length(${files.data})), 0)`.mapWith(Number) })
      .from(files)
      .innerJoin(agencies, eq(agencies.id, files.agencyId))
      .where(ne(agencies.status, "VERIFIED"));
    return row?.bytes ?? 0;
  };

  it("pauses sign-ups for the rest of the Tehran day at the daily limit", async () => {
    // A day with no other accounts. 23:00 in Tehran is still the same day there.
    const morning = new Date("2030-03-01T06:00:00+03:30");
    const night = new Date("2030-03-01T23:00:00+03:30");
    await signUp("limit1@example.com", 2, morning);
    await signUp("limit2@example.com", 2, night);
    await expect(signUp("limit3@example.com", 2, night)).rejects.toMatchObject({
      code: "SIGNUPS_PAUSED",
      statusCode: 503,
    });
    const [saved] = await testDb.db
      .select()
      .from(users)
      .where(eq(users.email, "limit3@example.com"));
    expect(saved).toBeUndefined();
    // Midnight in Tehran starts a new day.
    await signUp("limit3@example.com", 2, new Date("2030-03-02T00:00:00+03:30"));
  });

  it("sends the code to the website when sign-ups are paused", async () => {
    await register();
    const limited = await buildApp(
      loadConfig({
        NODE_ENV: "test",
        LOG_LEVEL: "silent",
        DATABASE_URL: testDb.url,
        WEB_ORIGIN: ORIGIN,
        MAX_DAILY_SIGNUPS: "1",
      }),
    );
    try {
      const response = await limited.inject({
        method: "POST",
        url: "/api/agency/register",
        headers: { origin: ORIGIN },
        payload: {
          email: "paused@example.com",
          password: PASSWORD,
          locale: "en",
          nameFa: "آژانس",
          nameEn: "Agency",
        },
      });
      expect(response.statusCode).toBe(503);
      expect(response.json()).toMatchObject({ code: "SIGNUPS_PAUSED" });
    } finally {
      await limited.close();
    }
  });

  it("limits the files of agencies that are not verified, in total", async () => {
    const agency = await register();
    const limits = { maxUnverifiedBytes: (await storedUnverified()) + PDF.length };

    await replaceAgencyFile(testDb.db, agency.id, "LICENSE", PDF, limits);
    // Replacing a file frees the old one first, so it still fits.
    await replaceAgencyFile(testDb.db, agency.id, "LICENSE", PDF, limits);
    const before = await findAgency(agency.id);
    await expect(
      replaceAgencyFile(testDb.db, agency.id, "LOGO", PNG, limits),
    ).rejects.toMatchObject({ code: "STORAGE_FULL", statusCode: 503 });
    const after = await findAgency(agency.id);
    expect(after).toEqual(before);
    expect(after.logoUrl).toBeNull();
    expect(await storedUnverified()).toBe(limits.maxUnverifiedBytes);

    // A failed replacement keeps the old file.
    await expect(
      replaceAgencyFile(testDb.db, agency.id, "LICENSE", Buffer.concat([PDF, PDF]), limits),
    ).rejects.toMatchObject({ code: "STORAGE_FULL" });
    expect((await findAgency(agency.id)).licenseDocUrl).toBe(before.licenseDocUrl);
    const license = await send({
      url: before.licenseDocUrl ?? "",
      headers: { cookie: agency.cookie },
    });
    expect(license.statusCode).toBe(200);

    // Verified agencies are checked already, so they are not limited.
    const verified = await registerVerified();
    await replaceAgencyFile(testDb.db, verified.id, "LOGO", PNG, limits);
  });
});

describe("agency review", () => {
  it("needs a website and a license", async () => {
    const agency = await register();
    expect((await findAgency(agency.id)).missing).toEqual(["websiteUrl", "license"]);
    expect((await verify(agency.id)).json()).toMatchObject({ code: "PROFILE_INCOMPLETE" });
    await agency.request("PUT", "/me", PROFILE);
    await agency.upload("/documents", PDF);
    expect((await verify(agency.id)).statusCode).toBe(204);
    expect(await findAgency(agency.id)).toMatchObject({ status: "VERIFIED", missing: [] });
  });

  it("cannot approve details that changed after the admin saw them", async () => {
    const agency = await register();
    await agency.request("PUT", "/me", PROFILE);
    await agency.upload("/documents", PDF);
    const { revision } = await findAgency(agency.id);
    await agency.request("PUT", "/me", { ...PROFILE, websiteUrl: "https://scam.example.com" });
    const response = await admin("POST", `/agencies/${agency.id}/verify`, { revision });
    expect(response.json()).toMatchObject({ code: "PROFILE_CHANGED" });
    expect((await findAgency(agency.id)).status).toBe("PENDING");
  });

  it("hides a verified agency when its details change, but not its contact details", async () => {
    const agency = await registerVerified();
    await buy(agency);
    await agency.request("PUT", "/me", { ...PROFILE, phone: "456", languages: ["tr"] });
    expect(await getSponsors("CA")).toMatchObject([{ languages: ["tr"] }]);

    for (const change of [
      () => agency.request("PUT", "/me", { ...PROFILE, websiteUrl: "https://new.example.com" }),
      () => agency.upload("/logo", PNG, "image/png"),
      () => agency.upload("/documents", PDF),
    ]) {
      expect((await change()).statusCode).toBe(204);
      expect((await findAgency(agency.id)).status).toBe("PENDING");
      expect(await getSponsors("CA")).toEqual([]);
      expect((await verify(agency.id)).statusCode).toBe(204);
      expect(await getSponsors("CA")).toHaveLength(1);
    }
  });

  it("suspends at once, and only an admin can undo it", async () => {
    const agency = await registerVerified();
    const [sponsorship] = await findSponsorships(await buy(agency));
    expect(await getSponsors("CA")).toHaveLength(1);

    expect((await admin("POST", `/agencies/${agency.id}/suspend`)).statusCode).toBe(204);
    expect(await getSponsors("CA")).toEqual([]);
    const click = await send({ method: "GET", url: `/go/${sponsorship!.id}` });
    expect(click.headers.location).toBe(`${ORIGIN}/?country=CA`);
    await agency.request("PUT", "/me", { ...PROFILE, nameEn: "New name" });
    expect((await findAgency(agency.id)).status).toBe("SUSPENDED");
    expect((await order(agency, [item("CN")])).json()).toMatchObject({
      code: "AGENCY_NOT_VERIFIED",
    });

    await verify(agency.id);
    expect(await getSponsors("CA")).toHaveLength(1);
  });

  it("can review a rejected agency again after it changes", async () => {
    const agency = await register();
    expect((await admin("POST", `/agencies/${agency.id}/reject`)).statusCode).toBe(204);
    expect((await findAgency(agency.id)).status).toBe("REJECTED");
    expect((await admin("POST", `/agencies/${agency.id}/reject`)).json()).toMatchObject({
      code: "INVALID_STATUS",
    });
    await agency.request("PUT", "/me", PROFILE);
    expect((await findAgency(agency.id)).status).toBe("PENDING");
  });
});

describe("files", () => {
  const read = (url: string, cookie = "") => send({ method: "GET", url, headers: { cookie } });

  it("detects types from the content", () => {
    expect(detectType(PNG)).toBe("image/png");
    expect(detectType(PDF)).toBe("application/pdf");
    expect(detectType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectType(Buffer.from("<html>"))).toBeNull();
    expect(detectType(Buffer.alloc(0))).toBeNull();
  });

  it("shows licenses only to their owner and admins", async () => {
    const [agency, other] = [await registerVerified(), await registerVerified()];
    const url = (await findAgency(agency.id)).licenseDocUrl!;
    expect((await read(url)).statusCode).toBe(404);
    expect((await read(url, other.cookie)).statusCode).toBe(404);
    for (const cookie of [agency.cookie, adminCookie]) {
      const response = await read(url, cookie);
      expect(response.rawPayload).toEqual(PDF);
      expect(response.headers).toMatchObject({
        "content-type": "application/pdf",
        "cache-control": "private, no-store",
        "content-disposition": "attachment",
        "content-security-policy": "default-src 'none'; sandbox",
        "x-content-type-options": "nosniff",
      });
    }
    expect((await read("/api/files/1")).statusCode).toBe(400);
  });

  it("makes a logo public only while the agency is verified, and deletes the old one", async () => {
    const agency = await registerVerified();
    // The type comes from the content, whatever the request says.
    expect((await agency.upload("/logo", PNG, "image/jpeg")).statusCode).toBe(204);
    const url = (await findAgency(agency.id)).logoUrl!;
    expect((await read(url)).statusCode).toBe(404);
    expect((await read(url, agency.cookie)).statusCode).toBe(200);
    await verify(agency.id);
    expect((await read(url)).headers).toMatchObject({
      "content-type": "image/png",
      "cache-control": "public, max-age=300",
    });
    await admin("POST", `/agencies/${agency.id}/suspend`);
    expect((await read(url)).statusCode).toBe(404);

    await agency.upload("/logo", PNG, "image/png");
    expect((await read(url, adminCookie)).statusCode).toBe(404);
    const logos = await testDb.db
      .select()
      .from(files)
      .where(and(eq(files.agencyId, agency.id), eq(files.kind, "LOGO")));
    expect(logos).toHaveLength(1);
  });

  it("rejects other types, other content and files that are too big", async () => {
    const agency = await register();
    const invalid = await agency.upload("/documents", Buffer.from("<script>"), "application/pdf");
    expect(invalid.json()).toMatchObject({ statusCode: 400, code: "FILE_INVALID" });
    expect((await agency.upload("/logo", PDF, "image/png")).statusCode).toBe(400);
    expect(
      (await agency.upload("/logo", Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]), "image/png"))
        .statusCode,
    ).toBe(400);
    expect((await agency.upload("/documents", PDF, "text/html")).statusCode).toBe(415);
    expect((await agency.request("POST", "/documents", { file: 1 })).statusCode).toBe(415);
    const big = Buffer.concat([PDF, Buffer.alloc(MAX_DOCUMENT_BYTES)]);
    expect((await agency.upload("/documents", big)).statusCode).toBe(413);
    expect((await findAgency(agency.id)).licenseDocUrl).toBeNull();
  });
});

describe("slots and prices", () => {
  it("offers only countries that need a visa or an online one", async () => {
    const agency = await register();
    const list = async (lang: string) =>
      z
        .array(sponsorCountrySchema)
        .parse((await agency.request("GET", `/slots/countries?lang=${lang}`)).json());
    expect(await list("en")).toEqual([
      { iso2: "CA", name: "Canada", tier: "A" },
      { iso2: "CN", name: "China", tier: "B" },
      { iso2: "SG", name: "Singapore", tier: "C" },
      { iso2: "LK", name: "Sri Lanka", tier: "C" },
    ]);
    expect((await list("fa")).map(({ name }) => name)).toContain("کانادا");

    const slots = await getSlots(agency, "ca");
    expect(slots.slots.map(({ isFeatured, state }) => [isFeatured, state])).toEqual([
      [true, "free"],
      [false, "free"],
      [false, "free"],
    ]);
    expect(slots.prices).toContainEqual({
      isFeatured: true,
      months: 12,
      currency: "IRR",
      amount: PRICE * 12 * 2 * 10,
    });
    for (const iso2 of ["GE", "OM", "LY"]) {
      const response = await agency.request("GET", `/slots/available?country=${iso2}`);
      expect(response.json()).toMatchObject({ code: "COUNTRY_NOT_ELIGIBLE" });
    }
    expect((await agency.request("GET", "/slots/available?country=ZZ")).statusCode).toBe(404);
  });

  it("only shows prices that can be paid", async () => {
    const settings = async () =>
      adminSponsorSettingsSchema.parse((await admin("GET", "/sponsor-settings")).json());
    const getPublic = async () =>
      pricesResponseSchema.parse(
        (await send({ method: "GET", url: "/api/sponsorship-prices" })).json(),
      ).prices;
    const instructions = { currency: "IRR", textFa: "متن", textEn: "Text" };
    const save = (values: object) =>
      admin("PUT", "/sponsor-settings/instructions", { ...instructions, ...values });

    expect((await settings()).prices).toHaveLength(24);
    expect((await getPublic()).some(({ currency }) => currency === "IRR")).toBe(true);
    expect((await save({ textEn: null })).statusCode).toBe(400);
    expect((await save({ textEn: "متن" })).statusCode).toBe(400);

    expect((await save({ textFa: " ", textEn: "" })).statusCode).toBe(204);
    expect((await getPublic()).some(({ currency }) => currency === "IRR")).toBe(false);
    const agency = await registerVerified();
    expect((await order(agency)).json()).toMatchObject({ code: "CURRENCY_UNAVAILABLE" });
    expect((await save({})).statusCode).toBe(204);

    const price = { tier: "A", isFeatured: true, months: 1, currency: "IRR", amount: 5 };
    for (const prices of [
      [price, price],
      [{ ...price, amount: 0 }],
      [{ ...price, amount: 1.5 }],
      [{ ...price, months: 2 }],
    ]) {
      expect((await admin("PUT", "/sponsor-settings/prices", { prices })).statusCode).toBe(400);
    }
    await admin("PUT", "/sponsor-settings/prices", { prices: [price] });
    expect((await order(agency, [item("CA", 2)])).json()).toMatchObject({ code: "PRICE_MISSING" });
    expect((await order(agency)).statusCode).toBe(201);
    await setPrices();
  });

  it("lets admins change a country's tier and number of slots", async () => {
    const agency = await registerVerified();
    const save = (iso2: string, values: object) => admin("PATCH", `/countries/${iso2}`, values);
    expect((await save("SG", { tier: "A", maxSponsorSlots: 1 })).statusCode).toBe(204);
    expect((await save("SG", { tier: "D", maxSponsorSlots: 1 })).statusCode).toBe(400);
    expect((await save("ZZ", { tier: "A", maxSponsorSlots: 1 })).statusCode).toBe(404);
    const slots = await getSlots(agency, "SG");
    expect(slots.country.tier).toBe("A");
    expect(slots.slots).toHaveLength(1);
    expect((await order(agency, [item("SG", 2)])).json()).toMatchObject({ code: "SLOT_TAKEN" });

    // Seeding again must not undo it.
    await seedCountries(testDb.db);
    const [country] = await testDb.db.select().from(countries).where(eq(countries.iso2, "SG"));
    expect(country).toMatchObject({ tier: "A", maxSponsorSlots: 1 });
    await save("SG", { tier: "C", maxSponsorSlots: 3 });
  });
});

describe("orders", () => {
  it("goes from order to receipt, payment and display", async () => {
    const agency = await registerVerified();
    const response = await order(agency, [item("CA"), item("SG", 2, 12)]);
    expect(response.statusCode).toBe(201);
    const { paymentId, redirectUrl } = orderResponseSchema.parse(response.json());
    expect(redirectUrl).toBeNull();
    expect(await getSponsors("CA")).toEqual([]);

    const list = async (lang: string) =>
      z
        .array(agencyPaymentSchema)
        .parse((await agency.request("GET", `/payments?lang=${lang}`)).json());
    expect(await list("en")).toMatchObject([
      {
        id: paymentId,
        status: "PENDING",
        // Featured in tier A for a month, and a normal slot in tier C for a year.
        amount: PRICE * 2 * 10 + PRICE * 12,
        instructions: expect.any(String),
        receiptUrl: null,
        sponsorships: [{ countryName: "Canada" }, { countryName: "Singapore", months: 12 }],
      },
    ]);

    const other = await registerVerified();
    expect((await other.upload(`/payments/${paymentId}/receipt`, PNG)).statusCode).toBe(404);
    expect((await other.request("POST", `/payments/${paymentId}/cancel`)).statusCode).toBe(404);
    expect((await agency.upload(`/payments/${paymentId}/receipt`, PDF)).statusCode).toBe(204);
    expect((await agency.upload(`/payments/${paymentId}/receipt`, PNG)).statusCode).toBe(204);
    expect((await agency.request("POST", `/payments/${paymentId}/cancel`)).json()).toMatchObject({
      code: "RECEIPT_UPLOADED",
    });

    const [payment] = z.array(adminPaymentSchema).parse((await admin("GET", "/payments")).json());
    expect(payment).toMatchObject({ id: paymentId, agency: { id: agency.id } });
    const receipt = (cookie: string) =>
      send({ method: "GET", url: payment!.receiptUrl!, headers: { cookie } });
    expect((await receipt(adminCookie)).rawPayload).toEqual(PNG);
    expect((await receipt(other.cookie)).statusCode).toBe(404);

    const markPaid = () =>
      admin("POST", `/payments/${paymentId}/mark-paid`, { reference: "bank-1" });
    expect((await markPaid()).statusCode).toBe(204);
    expect((await markPaid()).json()).toMatchObject({ code: "PAYMENT_NOT_OPEN" });
    expect((await agency.upload(`/payments/${paymentId}/receipt`, PNG)).json()).toMatchObject({
      code: "PAYMENT_NOT_OPEN",
    });
    expect(await findPayment(paymentId)).toMatchObject({
      status: "PAID",
      gatewayRef: "bank-1",
      decidedBy: expect.any(Number),
    });
    expect((await list("fa"))[0]?.instructions).toBeNull();

    // The English description is missing, so nothing replaces it.
    const common = { logoUrl: null, isFeatured: true, languages: ["fa", "en"] };
    expect(await getSponsors("CA")).toEqual([
      {
        ...common,
        id: expect.any(Number),
        name: PROFILE.nameFa,
        description: PROFILE.descriptionFa,
      },
    ]);
    expect(await getSponsors("CA", "en")).toMatchObject([
      { name: PROFILE.nameEn, description: null },
    ]);
    const text = (await send({ method: "GET", url: "/api/visa/CA" })).body;
    for (const secret of ["agency.example.com", agency.email, "L-1", "/api/files"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("sorts sponsors by position, with the featured one first", async () => {
    const list = [await registerVerified(), await registerVerified(), await registerVerified()];
    for (const [index, agency] of list.entries()) await buy(agency, [item("CA", 3 - index)]);
    const sponsors = await getSponsors("CA");
    expect(sponsors.map(({ isFeatured }) => isFeatured)).toEqual([true, false, false]);
    const rows = await testDb.db.select().from(sponsorships);
    const positions = sponsors.map(({ id }) => rows.find((row) => row.id === id)?.position);
    expect(positions).toEqual([1, 2, 3]);
  });

  it("never gives a slot to two agencies that order it at the same time", async () => {
    const list = await Promise.all([1, 2, 3].map(() => registerVerified()));
    const responses = await Promise.all(
      list.flatMap((agency) => [
        order(agency, [item("CA"), item("SG")]),
        order(agency, [item("SG"), item("CA")]),
      ]),
    );
    expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([
      201, 409, 409, 409, 409, 409,
    ]);
    expect(await testDb.db.select().from(sponsorships)).toHaveLength(2);
    expect((await getSlots(list[0]!, "CA")).slots[0]).toMatchObject({
      state: "taken",
      availableFrom: null,
    });
  });

  it("rejects agencies, countries and items that are not allowed", async () => {
    expect((await order(await register())).json()).toMatchObject({ code: "AGENCY_NOT_VERIFIED" });
    const agency = await registerVerified();
    expect((await order(agency, [item("CA"), item("GE")])).json()).toMatchObject({
      code: "COUNTRY_NOT_ELIGIBLE",
    });
    expect((await order(agency, [item("CA", 4)])).json()).toMatchObject({ code: "SLOT_TAKEN" });
    for (const items of [
      [],
      [item("CA"), item("CA", 1, 12)],
      [item("CA", 0)],
      [item("CA", 1, 2)],
    ]) {
      expect((await order(agency, items)).statusCode).toBe(400);
    }
    expect((await order(agency, [item("CA")], "USD")).statusCode).toBe(400);
    // Nothing from the failed orders was saved.
    expect(await testDb.db.select().from(payments)).toEqual([]);
  });

  it("limits unpaid orders, and frees the slots of cancelled and rejected ones", async () => {
    const agency = await registerVerified();
    const items = ["CA", "CN", "SG"].flatMap((iso2) => [item(iso2, 1), item(iso2, 2)]);
    const ids: number[] = [];
    for (const entry of items.slice(0, MAX_OPEN_ORDERS)) {
      ids.push(orderResponseSchema.parse((await order(agency, [entry])).json()).paymentId);
    }
    const tooMany = await order(agency, items.slice(MAX_OPEN_ORDERS));
    expect(tooMany.json()).toMatchObject({ code: "TOO_MANY_ORDERS" });

    expect((await agency.request("POST", `/payments/${ids[0]}/cancel`)).statusCode).toBe(204);
    expect((await admin("POST", `/payments/${ids[1]}/reject`)).statusCode).toBe(204);
    expect(
      (await admin("POST", `/payments/${ids[1]}/mark-paid`, { reference: null })).json(),
    ).toMatchObject({ code: "PAYMENT_NOT_OPEN" });
    expect((await getSlots(agency, "CA")).slots.map(({ state }) => state)).toEqual([
      "free",
      "free",
      "free",
    ]);
    expect((await findPayment(ids[1]!)).status).toBe("FAILED");
  });

  it("drops unpaid orders after a while, but not ones with a receipt", async () => {
    const [agency, other] = [await registerVerified(), await registerVerified()];
    const created = new Date("2026-01-01T00:00:00Z");
    const late = new Date(created.getTime() + PAYMENT_DUE_HOURS * 60 * 60 * 1000);
    const place = (id: number, iso2: "CA" | "CN", now: Date) =>
      createOrder(
        testDb.db,
        DEFAULT_GATEWAYS,
        id,
        { currency: "IRR", items: [{ countryIso2: iso2, position: 1, months: 1 }] },
        now,
      );
    const unpaid = await place(agency.id, "CA", created);
    const withReceipt = await place(agency.id, "CN", created);
    await saveReceipt(testDb.db, agency.id, withReceipt.paymentId, PNG, created);

    const before = new Date(late.getTime() - 1);
    await expect(place(other.id, "CA", before)).rejects.toThrow("SLOT_TAKEN");
    await expect(saveReceipt(testDb.db, agency.id, unpaid.paymentId, PNG, late)).rejects.toThrow(
      "PAYMENT_NOT_OPEN",
    );
    // The next order frees the slot, even if the daily job has not run yet.
    await place(other.id, "CA", late);
    expect((await findPayment(unpaid.paymentId)).status).toBe("FAILED");
    await expect(settlePayment(testDb.db, unpaid.paymentId, {}, late)).rejects.toThrow(
      "PAYMENT_NOT_OPEN",
    );
    await expect(place(other.id, "CN", late)).rejects.toThrow("SLOT_TAKEN");
    await settlePayment(testDb.db, withReceipt.paymentId, {}, addDays(late, 5));

    expect(await job(addDays(late, 3))).toMatchObject({ cancelledOrders: 1 });
  });

  it("renews from the end of the current time, and only once", async () => {
    const [agency, other] = [await registerVerified(), await registerVerified()];
    const [first] = await findSponsorships(await buy(agency));
    expect((await getSlots(agency, "CA")).slots[0]).toMatchObject({
      state: "renewal",
      availableFrom: first!.endsAt.toISOString(),
    });
    expect((await getSlots(other, "CA")).slots[0]).toMatchObject({
      state: "taken",
      availableFrom: first!.endsAt.toISOString(),
    });

    const [second] = await findSponsorships(await buy(agency, [item("CA", 1, 12)]));
    expect(second!.startsAt).toEqual(first!.endsAt);
    expect(second!.endsAt).toEqual(addMonths(first!.endsAt, 12));
    expect(await getSponsors("CA")).toHaveLength(1);
    expect((await order(agency)).json()).toMatchObject({ code: "SLOT_TAKEN" });
  });

  it("gives the full time when an order is paid late", async () => {
    const agency = await registerVerified();
    const { paymentId } = orderResponseSchema.parse((await order(agency)).json());
    const paidAt = addDays(new Date(), 2);
    await settlePayment(testDb.db, paymentId, {}, paidAt);
    const [sponsorship] = await findSponsorships(paymentId);
    expect(sponsorship).toMatchObject({ startsAt: paidAt, endsAt: addMonths(paidAt, 1) });
  });

  it("records refunds, and can end one sponsorship early", async () => {
    const agency = await registerVerified();
    const paymentId = await buy(agency, [item("CA"), item("SG")]);
    const list = z
      .array(adminSponsorshipSchema)
      .parse((await admin("GET", "/sponsorships")).json());
    const canada = list.find(({ countryIso2 }) => countryIso2 === "CA")!;
    const cancel = () => admin("POST", `/sponsorships/${canada.id}/cancel`);
    expect((await cancel()).statusCode).toBe(204);
    expect((await cancel()).json()).toMatchObject({ code: "INVALID_STATUS" });
    expect(await getSponsors("CA")).toEqual([]);
    expect(await getSponsors("SG")).toHaveLength(1);

    expect((await admin("POST", `/payments/${paymentId}/refund`)).statusCode).toBe(204);
    expect(await getSponsors("SG")).toEqual([]);
    expect((await findPayment(paymentId)).status).toBe("REFUNDED");
    expect((await admin("POST", `/payments/${paymentId}/refund`)).statusCode).toBe(409);
  });

  it("stops showing and selling a country that no longer needs a visa", async () => {
    const agency = await registerVerified();
    await buy(agency);
    const { paymentId } = orderResponseSchema.parse((await order(agency, [item("CA", 2)])).json());
    const setStatus = (status: "VISA_FREE" | "VISA_REQUIRED") =>
      testDb.db
        .update(visaEntries)
        .set({ status })
        .where(and(eq(visaEntries.snapshotId, snapshotId), eq(visaEntries.countryIso2, "CA")));
    await setStatus("VISA_FREE");
    try {
      expect(await getSponsors("CA")).toEqual([]);
      const response = await admin("POST", `/payments/${paymentId}/mark-paid`, { reference: "" });
      expect(response.json()).toMatchObject({ code: "COUNTRY_NOT_ELIGIBLE" });
      const list = (await agency.request("GET", "/sponsorships")).json();
      expect(list[0]).toMatchObject({ isCountryEligible: false });
    } finally {
      await setStatus("VISA_REQUIRED");
    }
    expect(await getSponsors("CA")).toHaveLength(1);
  });
});

describe("payment gateways", () => {
  const callback = (gateway = testGateway.id) =>
    send({ method: "POST", url: `/api/payments/callback/${gateway}`, payload: {} });

  it("activates an order after a verified callback, and only once", async () => {
    const agency = await registerVerified();
    const response = await order(agency, [item("CA")], "USDT");
    const { paymentId, redirectUrl } = orderResponseSchema.parse(response.json());
    expect(redirectUrl).toBe(`https://pay.example.com/${paymentId}`);
    const { amount, gatewayRef } = await findPayment(paymentId);
    expect(gatewayRef).toBe(`ref-${paymentId}`);

    expect((await callback()).statusCode).toBe(404);
    expect((await callback("manual")).statusCode).toBe(404);
    expect((await callback("unknown")).statusCode).toBe(404);

    const result: PaymentResult = {
      paymentId,
      isPaid: true,
      amount,
      currency: "USDT",
      gatewayRef: "paid-1",
      raw: { ok: true },
    };
    for (const wrong of [{ amount: amount - 1n }, { currency: "IRR" } as const]) {
      callbackResult = { ...result, ...wrong };
      expect((await callback()).statusCode).toBe(409);
      expect((await findPayment(paymentId)).status).toBe("PENDING");
    }

    callbackResult = result;
    expect((await callback()).statusCode).toBe(204);
    const [sponsorship] = await findSponsorships(paymentId);
    expect(await findPayment(paymentId)).toMatchObject({
      status: "PAID",
      gatewayRef: "paid-1",
      rawCallback: { ok: true },
    });
    expect((await callback()).statusCode).toBe(204);
    expect((await findSponsorships(paymentId))[0]).toEqual(sponsorship);
    expect(await getSponsors("CA")).toHaveLength(1);
  });

  it("frees the slots when a payment fails or cannot start", async () => {
    const agency = await registerVerified();
    const response = await order(agency, [item("CA")], "USDT");
    const { paymentId } = orderResponseSchema.parse(response.json());
    callbackResult = {
      paymentId,
      isPaid: false,
      amount: 0n,
      currency: "USDT",
      gatewayRef: "failed-1",
      raw: null,
    };
    expect((await callback()).statusCode).toBe(204);
    expect((await findPayment(paymentId)).status).toBe("FAILED");

    startFails = true;
    const failed = await order(agency, [item("CA")], "USDT");
    expect(failed.json()).toMatchObject({ statusCode: 502, code: "GATEWAY_FAILED" });
    expect((await getSlots(agency, "CA")).slots[0]?.state).toBe("free");
  });

  it("cannot use one gateway's callback for another gateway's payment", async () => {
    const agency = await registerVerified();
    const { paymentId } = orderResponseSchema.parse((await order(agency)).json());
    const { amount } = await findPayment(paymentId);
    callbackResult = {
      paymentId,
      isPaid: true,
      amount,
      currency: "IRR",
      gatewayRef: "x",
      raw: null,
    };
    expect((await callback()).statusCode).toBe(404);
    expect((await findPayment(paymentId)).status).toBe("PENDING");
  });
});

describe("tracking", () => {
  const visit = (url: string, headers: Record<string, string> = {}, remoteAddress = "10.1.1.1") =>
    send({ method: "GET", url, remoteAddress, headers: { "user-agent": CHROME, ...headers } });
  const impression = (sponsorshipIds: number[], remoteAddress: string, userAgent = CHROME) =>
    send({
      method: "POST",
      url: "/api/events/impression",
      remoteAddress,
      headers: { "user-agent": userAgent },
      payload: { sponsorshipIds },
    });
  const countEvents = async (type: "IMPRESSION" | "CLICK") =>
    (await testDb.db.select().from(sponsorEvents).where(eq(sponsorEvents.type, type))).length;

  it("redirects clicks and counts each visitor once a day", async () => {
    const agency = await registerVerified();
    const [sponsorship] = await findSponsorships(await buy(agency));
    const url = `/go/${sponsorship!.id}`;
    const response = await visit(url);
    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(
      "https://agency.example.com/visa?ref=1&utm_source=iran-pass&utm_medium=sponsored&utm_campaign=canada",
    );
    expect(response.headers["cache-control"]).toBe("no-store");

    await visit(url);
    expect(await countEvents("CLICK")).toBe(1);
    // None of these is a person who clicked.
    for (const headers of [
      { "user-agent": "Googlebot/2.1" },
      { "user-agent": "" },
      { "sec-purpose": "prefetch" },
    ] as Record<string, string>[]) {
      expect((await visit(url, headers, "10.1.1.2")).statusCode).toBe(302);
    }
    await send({ method: "HEAD", url, headers: { "user-agent": CHROME } });
    expect(await countEvents("CLICK")).toBe(1);
    await visit(url, { "user-agent": "Mozilla/5.0 (Linux; CUBOT_X19)" });
    await visit(url, {}, "10.1.1.3");
    expect(await countEvents("CLICK")).toBe(3);

    expect((await visit("/go/999999")).headers.location).toBe(`${ORIGIN}/`);
    expect((await visit("/go/x")).statusCode).toBe(400);
  });

  it("saves batches of impressions, but only of sponsors that are shown", async () => {
    const agency = await registerVerified();
    const ids = (await findSponsorships(await buy(agency, [item("CA"), item("SG")]))).map(
      ({ id }) => id,
    );
    const pending = orderResponseSchema.parse((await order(agency, [item("CN")])).json());
    const [unpaid] = await findSponsorships(pending.paymentId);

    const all = [...ids, ...ids, unpaid!.id, 999999];
    expect((await impression(all, "10.2.1.1")).statusCode).toBe(204);
    await impression(ids, "10.2.1.1");
    expect(await countEvents("IMPRESSION")).toBe(2);
    await impression(ids, "10.2.1.2");
    await impression(ids, "10.2.1.3", "bingbot/2.0");
    expect(await countEvents("IMPRESSION")).toBe(4);
    for (const invalid of [[], [0], Array.from({ length: 21 }, (_, index) => index + 1)]) {
      expect((await impression(invalid, "10.2.1.4")).statusCode).toBe(400);
    }
  });

  it("never saves addresses, and forgets each day's salt", async () => {
    const agency = await registerVerified();
    const [sponsorship] = await findSponsorships(await buy(agency));
    const visitor = { ip: "203.0.113.7", userAgent: CHROME };
    const today = new Date();
    const target = { sponsorship: { id: sponsorship!.id, countryIso2: "CA" }, url: "" };
    await saveClick(testDb.db, target, visitor, today);
    await saveImpressions(testDb.db, [sponsorship!.id], visitor, today);
    const [firstSalt] = await testDb.db.select().from(dailySalts);
    const tomorrow = addDays(today, 1);
    await saveClick(testDb.db, target, visitor, tomorrow);

    const salts = await testDb.db.select().from(dailySalts);
    expect(salts).toHaveLength(1);
    expect(salts[0]).not.toEqual(firstSalt);
    const events = await testDb.db.select().from(sponsorEvents);
    expect(events).toHaveLength(3);
    const clicks = events.filter(({ type }) => type === "CLICK");
    expect(clicks[0]?.dedupeHash).not.toBe(clicks[1]?.dedupeHash);
    const text = JSON.stringify(events, (_key, value) =>
      typeof value === "bigint" ? Number(value) : value,
    );
    expect(text).not.toContain(visitor.ip);
    expect(text).not.toContain("Chrome");

    await testDb.db.delete(dailySalts);
  });

  it("reports views and clicks by country and day, only to their agency", async () => {
    const [agency, other] = [await registerVerified(), await registerVerified()];
    const rows = await findSponsorships(await buy(agency, [item("CA"), item("SG")]));
    const now = new Date();
    const event = (index: number, type: "IMPRESSION" | "CLICK", daysAgo: number, hash: string) => ({
      sponsorshipId: rows[index]!.id,
      countryIso2: rows[index]!.countryIso2,
      type,
      createdAt: addDays(now, -daysAgo),
      dedupeHash: hash,
    });
    await testDb.db
      .insert(sponsorEvents)
      .values([
        event(0, "IMPRESSION", 0, "a"),
        event(0, "IMPRESSION", 0, "b"),
        event(0, "CLICK", 0, "a"),
        event(1, "IMPRESSION", 0, "a"),
        event(0, "IMPRESSION", 6, "c"),
        event(0, "IMPRESSION", 7, "d"),
      ]);

    const stats = async (from: TestAgency, query: string) =>
      agencyStatsResponseSchema.parse((await from.request("GET", `/stats?${query}`)).json());
    const today = getTehranDay(now);
    expect(await stats(agency, "days=7&lang=en")).toEqual({
      days: 7,
      countries: [
        { iso2: "CA", name: "Canada" },
        { iso2: "SG", name: "Singapore" },
      ],
      rows: [
        { date: today, countryIso2: "CA", impressions: 2, clicks: 1 },
        { date: today, countryIso2: "SG", impressions: 1, clicks: 0 },
        { date: getTehranDay(addDays(now, -6)), countryIso2: "CA", impressions: 1, clicks: 0 },
      ],
    });
    expect((await stats(agency, "lang=fa")).rows).toHaveLength(4);
    expect((await stats(other, "")).rows).toEqual([]);
    expect((await agency.request("GET", "/stats?days=8")).statusCode).toBe(400);
  });
});

describe("reports about agencies", () => {
  it("collects one report for each visitor and day, for admins to resolve", async () => {
    const agency = await registerVerified();
    const [sponsorship] = await findSponsorships(await buy(agency));
    const report = (values: object = {}, remoteAddress = "10.3.1.1") =>
      send({
        method: "POST",
        url: "/api/reports",
        remoteAddress,
        payload: { sponsorshipId: sponsorship!.id, reason: "fraud", details: " ", ...values },
      });
    expect((await report()).statusCode).toBe(204);
    expect((await report({ reason: "other" })).statusCode).toBe(204);
    expect((await report({ reason: "nonsense" })).statusCode).toBe(400);
    expect((await report({ sponsorshipId: 999999 })).statusCode).toBe(404);
    expect((await report({ details: "متن" }, "10.3.1.2")).statusCode).toBe(204);

    const list = async () =>
      z.array(adminReportSchema).parse((await admin("GET", "/reports")).json());
    const reports = await list();
    expect(reports).toMatchObject([
      { reason: "fraud", details: "متن", agency: { id: agency.id } },
      { reason: "fraud", details: null },
    ]);
    expect((await findAgency(agency.id)).openReports).toBe(2);
    const resolve = () => admin("POST", `/reports/${reports[0]!.id}/resolve`);
    expect((await resolve()).statusCode).toBe(204);
    expect((await resolve()).statusCode).toBe(404);
    expect(await list()).toHaveLength(1);
  });
});

describe("the daily job", () => {
  it("hides sponsors when their time is over, and then marks them as expired", async () => {
    const agency = await registerVerified();
    const [sponsorship] = await findSponsorships(await buy(agency));
    const { id, endsAt } = sponsorship!;
    const getStatus = async () =>
      (await testDb.db.select().from(sponsorships).where(eq(sponsorships.id, id)))[0]!.status;

    expect(await job(new Date(endsAt.getTime() - 1))).toMatchObject({ expired: 0 });
    expect(await job(endsAt)).toMatchObject({ expired: 1 });
    expect(await getStatus()).toBe("EXPIRED");
    expect(await job(endsAt)).toMatchObject({ expired: 0 });

    // Even if the job does not run, nobody sees it and its slot is free.
    await testDb.db
      .update(sponsorships)
      .set({ status: "ACTIVE", startsAt: addDays(new Date(), -31), endsAt: new Date() })
      .where(eq(sponsorships.id, id));
    expect(await getSponsors("CA")).toEqual([]);
    expect((await getSlots(agency, "CA")).slots[0]?.state).toBe("free");
  });

  it("sends one reminder a week before the end, in the agency's language", async () => {
    const [persian, english] = [await registerVerified("fa"), await registerVerified("en")];
    const [first] = await findSponsorships(await buy(persian));
    await buy(english, [item("SG")]);
    const sent: Mail[] = [];
    const due = addDays(first!.endsAt, -7);

    expect(await job(addDays(due, -1), sent)).toMatchObject({ remindersSent: 0 });
    // Without email, reminders stay due.
    expect(await job(addDays(due, 1))).toMatchObject({ remindersConfigured: false });
    expect(await job(addDays(due, 1), sent)).toMatchObject({ remindersSent: 2 });
    expect(await job(addDays(due, 2), sent)).toMatchObject({ remindersSent: 0 });

    const [fa, en] = sent;
    expect(fa).toMatchObject({ to: persian.email });
    expect(fa!.subject + fa!.text).toMatch(/کانادا/);
    expect(fa!.text).toMatch(/[۰-۹]/);
    expect(fa!.text).toContain(`${ORIGIN}/fa/agency/buy`);
    expect(en).toMatchObject({ to: english.email });
    expect(en!.subject + en!.text).toMatch(/Singapore/);
    expect(en!.subject + en!.text).not.toMatch(/\p{Script=Arabic}/u);
  });

  it("does not remind renewed or suspended agencies, and tries failed emails again", async () => {
    const [renewed, suspended, normal] = [
      await registerVerified(),
      await registerVerified(),
      await registerVerified(),
    ];
    const [first] = await findSponsorships(await buy(renewed));
    await buy(renewed);
    await buy(suspended, [item("SG")]);
    await admin("POST", `/agencies/${suspended.id}/suspend`);
    await buy(normal, [item("CN")]);
    const now = addDays(first!.endsAt, -1);

    const failing = {
      mailer: {
        send: async () => {
          throw new Error("The email service is down");
        },
      },
      webOrigin: ORIGIN,
      logFailure: () => {},
    };
    expect(await runDailySponsorships(testDb.db, failing, now)).toMatchObject({
      remindersSent: 0,
      remindersFailed: 1,
    });
    const sent: Mail[] = [];
    await job(now, sent);
    expect(sent.map(({ to }) => to)).toEqual([normal.email]);
  });

  it("runs with the cron token only, and sends real emails", async () => {
    const run = (authorization: string) =>
      send({
        method: "POST",
        url: "/api/internal/sponsorships/daily",
        headers: { authorization },
      });
    expect((await run("")).statusCode).toBe(401);
    expect((await run("Bearer wrong")).statusCode).toBe(401);

    const agency = await registerVerified("en");
    await buy(agency);
    await testDb.db.update(sponsorships).set({ endsAt: addDays(new Date(), 3) });
    const response = await run(`Bearer ${TOKEN}`);
    expect(response.json()).toEqual({
      expired: 0,
      cancelledOrders: 0,
      remindersSent: 1,
      remindersFailed: 0,
      remindersConfigured: true,
    });
    expect(smtp.emails).toHaveLength(1);
    expect(smtp.emails[0]).toContain(`To: ${agency.email}`);
    expect(smtp.emails[0]).toContain("Canada");
  });
});

it("keeps users and agencies in step", async () => {
  // A failed registration must not leave half of an account behind.
  const owners = await testDb.db
    .select()
    .from(users)
    .leftJoin(agencies, eq(agencies.ownerUserId, users.id))
    .where(eq(users.role, "AGENCY"));
  expect(owners.every((row) => row.agencies !== null)).toBe(true);
});
