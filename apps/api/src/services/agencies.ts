import { randomBytes } from "node:crypto";

import {
  type AdminAgency,
  adminAgencySchema,
  type Agency,
  type agencyRegisterRequestSchema,
  type AgencyProfile,
  agencySchema,
} from "@iran-pass/shared";
import { and, asc, count, desc, eq, isNull, sql } from "drizzle-orm";
import type { z } from "zod";

import { slugify } from "../db/country-data";
import type { Database } from "../db/client";
import { agencies, agencyReports, files, users } from "../db/schema";
import { createSession, type SessionUser } from "./auth";
import { AppError } from "./errors";
import { saveFile, toFileUrl } from "./files";
import { lockAgency } from "./orders";
import { hashPassword } from "./passwords";
import type { DatabaseOrTransaction } from "./snapshots";

type AgencyRow = typeof agencies.$inferSelect;

/**
 * What an admin checks. Changing any of it sends the agency back for review, which hides its
 * sponsorships: otherwise, a verified agency could turn into a different one.
 */
const REVIEWED_FIELDS = [
  "nameFa",
  "nameEn",
  "websiteUrl",
  "licenseNumber",
  "descriptionFa",
  "descriptionEn",
] as const satisfies (keyof AgencyProfile & keyof AgencyRow)[];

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

/** Creates an agency and its account, and logs it in. An admin still has to verify it. */
export async function registerAgency(
  db: Database,
  { email, password, locale, nameFa, nameEn }: z.output<typeof agencyRegisterRequestSchema>,
): Promise<{ token: string; user: SessionUser }> {
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ email, passwordHash, role: "AGENCY", locale })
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
    const needsReview = REVIEWED_FIELDS.some((field) => agency[field] !== values[field]);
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
): Promise<void> {
  await db.transaction(async (tx) => {
    const agency = await lockAgency(tx, id);
    const url = toFileUrl(await saveFile(tx, id, kind, data));
    await tx
      .update(agencies)
      .set({
        ...(kind === "LOGO" ? { logoUrl: url } : { licenseDocUrl: url }),
        ...reviewAgain(agency),
      })
      .where(eq(agencies.id, id));
    const oldUrl = kind === "LOGO" ? agency.logoUrl : agency.licenseDocUrl;
    if (oldUrl) {
      await tx
        .delete(files)
        .where(and(eq(files.agencyId, id), eq(sql`${toFileUrl("")} || ${files.id}`, oldUrl)));
    }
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
