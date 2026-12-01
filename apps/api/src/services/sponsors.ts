import { type Locale, type Sponsor, SPONSORED_STATUSES } from "@iran-pass/shared";
import { and, asc, desc, eq, gt, inArray, isNotNull, lte, type SQL } from "drizzle-orm";

import type { Database } from "../db/client";
import { agencies, countries, sponsorships, visaEntries } from "../db/schema";
import { findLatestPublishedSnapshot } from "./snapshots";

/**
 * The sponsorships that visitors can see right now, in display order. Nothing is cached, so a
 * suspended agency, or one whose time is over, disappears at once. It never depends on the daily
 * job.
 */
export async function findShownSponsorships(
  db: Database,
  condition: SQL | undefined,
  now = new Date(),
) {
  const snapshot = await findLatestPublishedSnapshot(db);
  if (!snapshot) return [];
  return db
    .select({
      id: sponsorships.id,
      countryIso2: sponsorships.countryIso2,
      countrySlug: countries.slug,
      isFeatured: sponsorships.isFeatured,
      agencyId: agencies.id,
      nameFa: agencies.nameFa,
      nameEn: agencies.nameEn,
      logoUrl: agencies.logoUrl,
      websiteUrl: agencies.websiteUrl,
      descriptionFa: agencies.descriptionFa,
      descriptionEn: agencies.descriptionEn,
      languages: agencies.languages,
    })
    .from(sponsorships)
    .innerJoin(agencies, eq(agencies.id, sponsorships.agencyId))
    .innerJoin(countries, eq(countries.iso2, sponsorships.countryIso2))
    .innerJoin(
      visaEntries,
      and(
        eq(visaEntries.countryIso2, sponsorships.countryIso2),
        eq(visaEntries.snapshotId, snapshot.id),
        inArray(visaEntries.status, [...SPONSORED_STATUSES]),
      ),
    )
    .where(
      and(
        condition,
        eq(sponsorships.status, "ACTIVE"),
        lte(sponsorships.startsAt, now),
        gt(sponsorships.endsAt, now),
        eq(agencies.status, "VERIFIED"),
        isNotNull(agencies.websiteUrl),
      ),
    )
    .orderBy(desc(sponsorships.isFeatured), asc(sponsorships.position), asc(sponsorships.id));
}

export async function getSponsors(db: Database, iso2: string, lang: Locale): Promise<Sponsor[]> {
  const rows = await findShownSponsorships(db, eq(sponsorships.countryIso2, iso2));
  return rows.map((row) => ({
    id: row.id,
    name: lang === "fa" ? row.nameFa : row.nameEn,
    logoUrl: row.logoUrl,
    // Never fall back to the other language.
    description: lang === "fa" ? row.descriptionFa : row.descriptionEn,
    languages: row.languages as Sponsor["languages"],
    isFeatured: row.isFeatured,
  }));
}
