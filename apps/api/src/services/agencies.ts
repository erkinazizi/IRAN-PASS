import { randomBytes } from "node:crypto";

import {
  type AdminAgency,
  adminAgencySchema,
  type Agency,
  type agencyRegisterRequestSchema,
  type AgencyProfile,
  agencySchema,
  REVIEWED_AGENCY_FIELDS,
} from "@iran-pass/shared";
import { and, asc, count, desc, eq, gte, isNull, lt, ne, sql } from "drizzle-orm";
import type { z } from "zod";

import { slugify } from "../db/country-data";
import type { Database } from "../db/client";
import { agencies, agencyReports, files, users } from "../db/schema";
import { createSession, type SessionUser } from "./auth";
import { getTehranDay } from "./dates";
import { AppError } from "./errors";
import { saveFile, toFileUrl } from "./files";
import { lockAgency } from "./orders";
import { hashPassword } from "./passwords";
import type { DatabaseOrTransaction } from "./snapshots";

type AgencyRow = typeof agencies.$inferSelect;

/** A suspended agency stays suspended, whatever it changes. */
function reviewAgain(agency: AgencyRow) {
  return {
    revision: agency.revision + 1,
    status: agency.status === "SUSPENDED" ? agency.status : ("PENDING" as const),
    verifiedAt: null,
  };
}

const toAgency = (
  row: AgencyRow,
  { email, locale }: Pick<typeof users.$inferSelect, "email" | "locale">,
) => agencySchema.parse({ ...row, email, locale });

/** Limits for accounts that nobody has checked yet. They come from the API's settings. */
export interface AgencyLimits {
  /** New agency accounts per day in Tehran, from all visitors together. */
  maxDailySignups: number;
  /** Bytes of files that agencies that are not verified can store, in total. */
  maxUnverifiedBytes: number;
}

// Each limit is checked and used in one transaction, so that requests at the same time cannot both
// get the last place. These keys only have to be different from each other.
const SIGNUP_LOCK = 7_310_001;
const UNVERIFIED_FILES_LOCK = 7_310_002;

const lock = (tx: DatabaseOrTransaction, key: number) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(${key})`);

/** Creates an agency and its account, and logs it in. An admin still has to verify it. */
export async function registerAgency(
  db: Database,
  { email, password, locale, nameFa, nameEn }: z.output<typeof agencyRegisterRequestSchema>,
  { maxDailySignups }: Pick<AgencyLimits, "maxDailySignups">,
  now = new Date(),
): Promise<{ token: string; user: SessionUser }> {
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    await lock(tx, SIGNUP_LOCK);
    const day = getTehranDay(now);
    const start = sql`(${day}::date::timestamp AT TIME ZONE 'Asia/Tehran')`;
    const end = sql`((${day}::date + 1)::timestamp AT TIME ZONE 'Asia/Tehran')`;
    const [today] = await tx
      .select({ count: count() })
      .from(users)
      .where(and(eq(users.role, "AGENCY"), gte(users.createdAt, start), lt(users.createdAt, end)));
    if ((today?.count ?? 0) >= maxDailySignups) throw new AppError("SIGNUPS_PAUSED");

    const [user] = await tx
      .insert(users)
      .values({ email, passwordHash, role: "AGENCY", locale, createdAt: now })
      .onConflictDoNothing({ target: users.email })
      .returning();
    if (!user) throw new AppError("EMAIL_TAKEN");
    const suffix = randomBytes(4).toString("hex");
    await tx.insert(agencies).values({
      nameFa,
      nameEn,
      slug: [slugify(nameEn), suffix].filter(Boolean).join("-"),
      ownerUserId: user.id,
    });
    return { token: await createSession(tx, user.id), user: { id: user.id, email } };
  });
}

/** The id of the agency that a user owns. */
export async function findAgencyId(db: Database, userId: number): Promise<number> {
  const [agency] = await db
    .select({ id: agencies.id })
    .from(agencies)
    .where(eq(agencies.ownerUserId, userId));
  if (!agency) throw new AppError("NOT_FOUND");
  return agency.id;
}

export async function getAgency(db: Database, id: number): Promise<Agency> {
  const [row] = await db
    .select({ agency: agencies, user: users })
    .from(agencies)
    .innerJoin(users, eq(users.id, agencies.ownerUserId))
    .where(eq(agencies.id, id));
  if (!row) throw new AppError("NOT_FOUND");
  return toAgency(row.agency, row.user);
}

export async function updateAgency(
  db: Database,
  id: number,
  { locale, ...values }: AgencyProfile,
): Promise<void> {
  await db.transaction(async (tx) => {
    const agency = await lockAgency(tx, id);
    // This hides its sponsorships until an admin has checked it again.
    const needsReview = REVIEWED_AGENCY_FIELDS.some((field) => agency[field] !== values[field]);
    await tx
      .update(agencies)
      .set({ ...values, ...(needsReview ? reviewAgain(agency) : {}) })
      .where(eq(agencies.id, id));
    await tx.update(users).set({ locale }).where(eq(users.id, agency.ownerUserId));
  });
}

/** Replaces the agency's logo or license, which an admin then has to check. */
export async function replaceAgencyFile(
  db: Database,
  id: number,
  kind: "LOGO" | "LICENSE",
  data: Buffer,
  { maxUnverifiedBytes }: Pick<AgencyLimits, "maxUnverifiedBytes">,
): Promise<void> {
  await db.transaction(async (tx) => {
    const agency = await lockAgency(tx, id);
    // First, so that replacing a file never counts both. Undone if anything below fails.
    const oldUrl = kind === "LOGO" ? agency.logoUrl : agency.licenseDocUrl;
    if (oldUrl) {
      await tx
        .delete(files)
        .where(and(eq(files.agencyId, id), eq(sql`${toFileUrl("")} || ${files.id}`, oldUrl)));
    }
    if (agency.status !== "VERIFIED") {
      await lock(tx, UNVERIFIED_FILES_LOCK);
      const [stored] = await tx
        .select({
          bytes: sql<number>`coalesce(sum(octet_length(${files.data})), 0)`.mapWith(Number),
        })
        .from(files)
        .innerJoin(agencies, eq(agencies.id, files.agencyId))
        .where(ne(agencies.status, "VERIFIED"));
      if ((stored?.bytes ?? 0) + data.length > maxUnverifiedBytes) {
        throw new AppError("STORAGE_FULL");
      }
    }
    const url = toFileUrl(await saveFile(tx, id, kind, data));
    await tx
      .update(agencies)
      .set({
        ...(kind === "LOGO" ? { logoUrl: url } : { licenseDocUrl: url }),
        ...reviewAgain(agency),
      })
      .where(eq(agencies.id, id));
  });
}

function findMissing({ websiteUrl, licenseDocUrl }: AgencyRow): AdminAgency["missing"] {
  return [
    ...(websiteUrl ? [] : (["websiteUrl"] as const)),
    ...(licenseDocUrl ? [] : (["license"] as const)),
  ];
}

/** Agencies that are waiting for review come first. */
export async function listAgencies(db: Database): Promise<AdminAgency[]> {
  const rows = await db
    .select({ agency: agencies, user: users })
    .from(agencies)
    .innerJoin(users, eq(users.id, agencies.ownerUserId))
    .orderBy(desc(sql`${agencies.status} = 'PENDING'`), asc(agencies.nameFa), asc(agencies.id));
  const reports = await db
    .select({ agencyId: agencyReports.agencyId, count: count() })
    .from(agencyReports)
    .where(isNull(agencyReports.resolvedAt))
    .groupBy(agencyReports.agencyId);
  const openReports = new Map(reports.map((row) => [row.agencyId, row.count]));
  return rows.map(({ agency, user }) =>
    adminAgencySchema.parse({
      ...toAgency(agency, user),
      revision: agency.revision,
      verifiedAt: agency.verifiedAt?.toISOString() ?? null,
      missing: findMissing(agency),
      openReports: openReports.get(agency.id) ?? 0,
    }),
  );
}

/** `revision` is what the admin saw: an agency must not be able to swap its details meanwhile. */
export async function verifyAgency(
  db: Database,
  id: number,
  revision: number,
  now = new Date(),
): Promise<void> {
  await db.transaction(async (tx) => {
    const agency = await lockAgency(tx, id);
    if (agency.revision !== revision) throw new AppError("PROFILE_CHANGED");
    if (findMissing(agency).length > 0) throw new AppError("PROFILE_INCOMPLETE");
    await setStatus(tx, id, { status: "VERIFIED", verifiedAt: now });
  });
}

/** Rejects an application. Changing its profile sends it for review again. */
export async function rejectAgency(db: Database, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const agency = await lockAgency(tx, id);
    if (agency.status !== "PENDING") throw new AppError("INVALID_STATUS");
    await setStatus(tx, id, { status: "REJECTED", verifiedAt: null });
  });
}

/** Hides everything from the agency at once, because it is only shown while it is verified. */
export async function suspendAgency(db: Database, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    await lockAgency(tx, id);
    await setStatus(tx, id, { status: "SUSPENDED", verifiedAt: null });
  });
}

function setStatus(
  tx: DatabaseOrTransaction,
  id: number,
  values: Pick<AgencyRow, "status" | "verifiedAt">,
) {
  return tx.update(agencies).set(values).where(eq(agencies.id, id));
}
