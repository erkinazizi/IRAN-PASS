import { REMINDER_DAYS } from "@iran-pass/shared";
import { aliasedTable, and, asc, eq, gt, gte, isNull, lte, notExists, sql } from "drizzle-orm";

import type { Database } from "../db/client";
import { agencies, countries, sponsorships, users } from "../db/schema";
import { addDays } from "../services/dates";
import type { Mailer } from "../services/mailer";
import { cancelOverdueOrders } from "../services/orders";
import { buildRenewalEmail } from "../services/renewal-email";
import { findEligibleCountries } from "../services/slots";
import { deleteOldSalts } from "../services/tracking";

export interface DailySponsorshipsOptions {
  /** Null if email is not set up. Reminders are then still due after it is. */
  mailer: Mailer | null;
  webOrigin: string;
  logFailure: (error: unknown) => void;
}

export interface DailySponsorshipsResult {
  expired: number;
  /** Orders that were not paid in time. */
  cancelledOrders: number;
  remindersSent: number;
  /** They are tried again the next day. */
  remindersFailed: number;
  remindersConfigured: boolean;
}

/**
 * Safe to run at any time and more than once. Visitors stop seeing a sponsor as soon as its time is
 * over, even if this job does not run.
 */
export async function runDailySponsorships(
  db: Database,
  { mailer, webOrigin, logFailure }: DailySponsorshipsOptions,
  now = new Date(),
): Promise<DailySponsorshipsResult> {
  const expired = await db
    .update(sponsorships)
    .set({ status: "EXPIRED" })
    .where(and(eq(sponsorships.status, "ACTIVE"), lte(sponsorships.endsAt, now)))
    .returning({ id: sponsorships.id });
  const cancelledOrders = await db.transaction((tx) => cancelOverdueOrders(tx, now));
  await deleteOldSalts(db, now);

  let remindersSent = 0;
  let remindersFailed = 0;
  const eligible = await findEligibleCountries(db);
  for (const reminder of mailer ? await findDueReminders(db, now) : []) {
    const { id, iso2, email, locale, nameFa, nameEn, endsAt } = reminder;
    // It cannot be renewed while the country has no sponsors.
    if (!eligible.has(iso2)) continue;
    // Marked first: a missed email is better than sending the same one again and again.
    const marked = await db
      .update(sponsorships)
      .set({ reminderSentAt: now })
      .where(and(eq(sponsorships.id, id), isNull(sponsorships.reminderSentAt)))
      .returning({ id: sponsorships.id });
    if (marked.length === 0) continue;
    try {
      const countryName = locale === "fa" ? nameFa : nameEn;
      await mailer?.send(buildRenewalEmail({ to: email, locale, countryName, endsAt, webOrigin }));
      remindersSent += 1;
    } catch (error) {
      logFailure(error);
      remindersFailed += 1;
      await db.update(sponsorships).set({ reminderSentAt: null }).where(eq(sponsorships.id, id));
    }
  }

  return {
    expired: expired.length,
    cancelledOrders,
    remindersSent,
    remindersFailed,
    remindersConfigured: mailer !== null,
  };
}

/** Sponsorships that end within a week, unless they are already renewed. */
function findDueReminders(db: Database, now: Date) {
  const renewal = aliasedTable(sponsorships, "renewal");
  return db
    .select({
      id: sponsorships.id,
      iso2: countries.iso2,
      email: users.email,
      locale: users.locale,
      nameFa: countries.nameFa,
      nameEn: countries.nameEn,
      endsAt: sponsorships.endsAt,
    })
    .from(sponsorships)
    .innerJoin(agencies, eq(agencies.id, sponsorships.agencyId))
    .innerJoin(users, eq(users.id, agencies.ownerUserId))
    .innerJoin(countries, eq(countries.iso2, sponsorships.countryIso2))
    .where(
      and(
        eq(sponsorships.status, "ACTIVE"),
        isNull(sponsorships.reminderSentAt),
        gt(sponsorships.endsAt, now),
        lte(sponsorships.endsAt, addDays(now, REMINDER_DAYS)),
        eq(agencies.status, "VERIFIED"),
        notExists(
          db
            .select({ one: sql`1` })
            .from(renewal)
            .where(
              and(
                eq(renewal.agencyId, sponsorships.agencyId),
                eq(renewal.countryIso2, sponsorships.countryIso2),
                eq(renewal.position, sponsorships.position),
                eq(renewal.status, "ACTIVE"),
                gte(renewal.startsAt, sponsorships.endsAt),
              ),
            ),
        ),
      ),
    )
    .orderBy(asc(sponsorships.id));
}
