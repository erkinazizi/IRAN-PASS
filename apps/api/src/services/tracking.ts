import { createHmac, randomBytes } from "node:crypto";

import {
  type AdminReport,
  type AgencyStatsResponse,
  type Locale,
  type reportRequestSchema,
} from "@iran-pass/shared";
import { and, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import type { z } from "zod";

import type { Database } from "../db/client";
import {
  agencies,
  agencyReports,
  countries,
  dailySalts,
  sponsorEvents,
  sponsorships,
} from "../db/schema";
import { getTehranDay } from "./dates";
import { AppError } from "./errors";
import { toAgencyName } from "./orders";
import { findShownSponsorships } from "./sponsors";

/** Who made a request. Only ever used to make a hash, and never saved or logged. */
export interface Visitor {
  ip: string;
  userAgent: string;
}

// Not "bot" alone: some CUBOT phones have it in their name.
const BOT = /(?<!cu)bot|crawl|spider|slurp|preview|headlesschrome|lighthouse|curl|wget|python|^$/i;

/** Reports to agencies must only count people. */
export const isBot = ({ userAgent }: Visitor) => BOT.test(userAgent);

/** Everyone gets the same salt all day, even after a restart. */
async function getDailySalt(db: Database, now: Date): Promise<string> {
  const day = getTehranDay(now);
  const find = () => db.select().from(dailySalts).where(eq(dailySalts.day, day));
  const [existing] = await find();
  if (existing) return existing.salt;

  await db
    .insert(dailySalts)
    .values({ day, salt: randomBytes(32).toString("base64url") })
    .onConflictDoNothing();
  await deleteOldSalts(db, now);
  const [created] = await find();
  if (!created) throw new Error("The daily salt was not saved");
  return created.salt;
}

/** Without its salt, a saved hash can no longer be connected to a visitor. */
export async function deleteOldSalts(db: Database, now: Date): Promise<void> {
  await db.delete(dailySalts).where(lt(dailySalts.day, getTehranDay(now)));
}

async function hashVisitor(db: Database, { ip, userAgent }: Visitor, now: Date): Promise<string> {
  const salt = await getDailySalt(db, now);
  return createHmac("sha256", salt)
    .update(JSON.stringify([ip, userAgent]))
    .digest("base64url");
}

type EventType = typeof sponsorEvents.$inferInsert.type;

/** Counts each visitor once a day for each sponsorship and type. */
async function saveEvents(
  db: Database,
  type: EventType,
  shown: readonly { id: number; countryIso2: string }[],
  visitor: Visitor,
  now: Date,
): Promise<void> {
  if (shown.length === 0 || isBot(visitor)) return;
  const dedupeHash = await hashVisitor(db, visitor, now);
  await db
    .insert(sponsorEvents)
    .values(
      shown.map(({ id, countryIso2 }) => ({
        sponsorshipId: id,
        type,
        countryIso2,
        dedupeHash,
        createdAt: now,
      })),
    )
    .onConflictDoNothing();
}

/** Ids that are not shown right now are ignored. */
export async function saveImpressions(
  db: Database,
  sponsorshipIds: readonly number[],
  visitor: Visitor,
  now = new Date(),
): Promise<void> {
  const condition = inArray(sponsorships.id, [...new Set(sponsorshipIds)]);
  const shown = await findShownSponsorships(db, condition, now);
  await saveEvents(db, "IMPRESSION", shown, visitor, now);
}

export interface ClickTarget {
  sponsorship: { id: number; countryIso2: string };
  url: string;
}

/** Where a click goes. Null if the sponsorship is not shown right now. */
export async function findClickTarget(db: Database, id: number): Promise<ClickTarget | null> {
  const [row] = await findShownSponsorships(db, eq(sponsorships.id, id));
  if (!row?.websiteUrl) return null;
  const url = new URL(row.websiteUrl);
  url.searchParams.set("utm_source", "iran-pass");
  url.searchParams.set("utm_medium", "sponsored");
  url.searchParams.set("utm_campaign", row.countrySlug);
  return { sponsorship: { id, countryIso2: row.countryIso2 }, url: url.href };
}

export async function saveClick(
  db: Database,
  { sponsorship }: ClickTarget,
  visitor: Visitor,
  now = new Date(),
): Promise<void> {
  await saveEvents(db, "CLICK", [sponsorship], visitor, now);
}

/** The country of any sponsorship, for visitors whose page is out of date. */
export async function findSponsorshipCountry(db: Database, id: number): Promise<string | null> {
  const [row] = await db
    .select({ iso2: sponsorships.countryIso2 })
    .from(sponsorships)
    .where(eq(sponsorships.id, id));
  return row?.iso2 ?? null;
}

export async function getAgencyStats(
  db: Database,
  agencyId: number,
  days: AgencyStatsResponse["days"],
  lang: Locale,
  now = new Date(),
): Promise<AgencyStatsResponse> {
  const day = sql<string>`to_char(${sponsorEvents.createdAt} AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD')`;
  const countType = (type: EventType) =>
    sql<number>`count(*) FILTER (WHERE ${sponsorEvents.type} = ${type})`.mapWith(Number);
  const firstDay = getTehranDay(new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000));

  const rows = await db
    .select({
      date: day,
      countryIso2: sponsorEvents.countryIso2,
      impressions: countType("IMPRESSION"),
      clicks: countType("CLICK"),
    })
    .from(sponsorEvents)
    .innerJoin(sponsorships, eq(sponsorships.id, sponsorEvents.sponsorshipId))
    .where(
      and(
        eq(sponsorships.agencyId, agencyId),
        sql`${sponsorEvents.createdAt} >= (${firstDay}::date::timestamp AT TIME ZONE 'Asia/Tehran')`,
      ),
    )
    .groupBy(sql`1, 2`)
    .orderBy(sql`1 DESC, 2`);

  const iso2s = [...new Set(rows.map(({ countryIso2 }) => countryIso2))];
  const named = iso2s.length
    ? await db.select().from(countries).where(inArray(countries.iso2, iso2s))
    : [];
  const collator = new Intl.Collator(lang);
  return {
    days,
    countries: named
      .map(({ iso2, nameFa, nameEn }) => ({ iso2, name: lang === "fa" ? nameFa : nameEn }))
      .sort((a, b) => collator.compare(a.name, b.name)),
    rows,
  };
}

// Reports about agencies

/** One report about an agency for each visitor and day. More are ignored. */
export async function saveReport(
  db: Database,
  { sponsorshipId, reason, details }: z.output<typeof reportRequestSchema>,
  visitor: Visitor,
  now = new Date(),
): Promise<void> {
  // Not only for what is shown now: it may have just been removed.
  const [sponsorship] = await db
    .select({ agencyId: sponsorships.agencyId })
    .from(sponsorships)
    .where(
      and(eq(sponsorships.id, sponsorshipId), inArray(sponsorships.status, ["ACTIVE", "EXPIRED"])),
    );
  if (!sponsorship) throw new AppError("NOT_FOUND");
  await db
    .insert(agencyReports)
    .values({
      agencyId: sponsorship.agencyId,
      reason,
      details,
      createdAt: now,
      dedupeHash: await hashVisitor(db, visitor, now),
    })
    .onConflictDoNothing();
}

export async function listOpenReports(db: Database): Promise<AdminReport[]> {
  const rows = await db
    .select({ report: agencyReports, agency: agencies })
    .from(agencyReports)
    .innerJoin(agencies, eq(agencies.id, agencyReports.agencyId))
    .where(isNull(agencyReports.resolvedAt))
    .orderBy(desc(agencyReports.id))
    .limit(500);
  return rows.map(({ report, agency }) => ({
    id: report.id,
    agency: toAgencyName(agency),
    reason: report.reason,
    details: report.details,
    createdAt: report.createdAt.toISOString(),
  }));
}

export async function resolveReport(
  db: Database,
  id: number,
  adminId: number,
  now = new Date(),
): Promise<void> {
  const resolved = await db
    .update(agencyReports)
    .set({ resolvedAt: now, resolvedBy: adminId })
    .where(and(eq(agencyReports.id, id), isNull(agencyReports.resolvedAt)))
    .returning({ id: agencyReports.id });
  if (resolved.length === 0) throw new AppError("NOT_FOUND");
}
