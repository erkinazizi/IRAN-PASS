import {
  HOME_COUNTRY_ISO2,
  type Locale,
  type SnapshotInfo,
  type StatsResponse,
  type VisaCountry,
  type VisaCountryResponse,
  type VisaCurrentResponse,
  type VisaExportResponse,
  type VisaHistoryItem,
  VisaStatus,
} from "@iran-pass/shared";
import { and, asc, count, eq, isNotNull, lte, ne } from "drizzle-orm";

import type { Database } from "../db/client";
import { countries, snapshots, visaEntries } from "../db/schema";
import { type DatabaseOrTransaction, findLatestPublishedSnapshot } from "./snapshots";

type CountryRow = typeof countries.$inferSelect;
type EntryRow = typeof visaEntries.$inferSelect;

async function getPublished(
  db: DatabaseOrTransaction,
): Promise<{ id: number; info: SnapshotInfo } | null> {
  const snapshot = await findLatestPublishedSnapshot(db);
  if (!snapshot?.publishedAt) return null;
  return {
    id: snapshot.id,
    info: {
      periodJalali: snapshot.periodJalali,
      periodGregorian: snapshot.periodGregorian,
      publishedAt: snapshot.publishedAt.toISOString(),
    },
  };
}

function toVisaCountry(country: CountryRow, entry: EntryRow | null, lang: Locale): VisaCountry {
  // Never fall back to the other language when a note is missing.
  const notes = lang === "fa" ? entry?.notesFa : entry?.notesEn;
  return {
    iso2: country.iso2,
    iso3: country.iso3,
    isoNumeric: country.isoNumeric,
    slug: country.slug,
    name: lang === "fa" ? country.nameFa : country.nameEn,
    status: entry?.status ?? VisaStatus.UNKNOWN,
    maxStayDays: entry?.maxStayDays ?? null,
    notes: notes?.trim() || null,
  };
}

/** Every country in the published snapshot, or null when nothing is published. */
export async function getCurrentVisas(
  db: Database,
  lang: Locale,
): Promise<VisaCurrentResponse | null> {
  const published = await getPublished(db);
  if (!published) return null;

  const rows = await db
    .select({ country: countries, entry: visaEntries })
    .from(visaEntries)
    .innerJoin(countries, eq(countries.iso2, visaEntries.countryIso2))
    .where(eq(visaEntries.snapshotId, published.id))
    // A fixed order keeps the response, and so its ETag, stable.
    .orderBy(asc(countries.iso2));

  return {
    lang,
    snapshot: published.info,
    countries: rows.map(({ country, entry }) => toVisaCountry(country, entry, lang)),
  };
}

/**
 * One destination. A known territory that the published snapshot does not cover is UNKNOWN.
 * Null when nothing is published, the code is unknown, or it is the home country.
 */
export async function getVisaCountry(
  db: Database,
  iso2: string,
  lang: Locale,
): Promise<VisaCountryResponse | null> {
  if (iso2 === HOME_COUNTRY_ISO2) return null;
  const published = await getPublished(db);
  if (!published) return null;

  const [row] = await db
    .select({ country: countries, entry: visaEntries })
    .from(countries)
    .leftJoin(
      visaEntries,
      and(eq(visaEntries.countryIso2, countries.iso2), eq(visaEntries.snapshotId, published.id)),
    )
    .where(eq(countries.iso2, iso2));
  if (!row) return null;

  return {
    lang,
    snapshot: published.info,
    country: {
      ...toVisaCountry(row.country, row.entry, lang),
      sourceUrl: row.entry?.sourceUrl ?? null,
      verifiedAt: row.entry?.verifiedAt?.toISOString() ?? null,
    },
  };
}

/**
 * When each country's status or maximum stay changed, oldest first. Archived snapshots count if
 * they were published. Drafts never do.
 */
async function getHistory(
  db: DatabaseOrTransaction,
  currentPublishedAt: Date,
): Promise<Map<string, VisaHistoryItem[]>> {
  const rows = await db
    .select({ entry: visaEntries, snapshot: snapshots })
    .from(visaEntries)
    .innerJoin(snapshots, eq(snapshots.id, visaEntries.snapshotId))
    .where(
      and(
        ne(snapshots.status, "DRAFT"),
        isNotNull(snapshots.publishedAt),
        lte(snapshots.publishedAt, currentPublishedAt),
      ),
    )
    .orderBy(asc(snapshots.publishedAt), asc(snapshots.id));

  const history = new Map<string, VisaHistoryItem[]>();
  for (const { entry, snapshot } of rows) {
    if (!snapshot.publishedAt) continue;
    const items = history.get(entry.countryIso2) ?? [];
    history.set(entry.countryIso2, items);
    const previous = items.at(-1);
    if (previous?.status === entry.status && previous.maxStayDays === entry.maxStayDays) continue;
    items.push({
      periodJalali: snapshot.periodJalali,
      periodGregorian: snapshot.periodGregorian,
      publishedAt: snapshot.publishedAt.toISOString(),
      status: entry.status,
      maxStayDays: entry.maxStayDays,
    });
  }
  return history;
}

/** The whole published snapshot in both languages, or null when nothing is published. */
export async function getVisaExport(db: Database): Promise<VisaExportResponse | null> {
  // One consistent view, even if an admin publishes between the queries.
  return db.transaction(
    async (tx) => {
      const published = await getPublished(tx);
      if (!published) return null;

      const rows = await tx
        .select({ country: countries, entry: visaEntries })
        .from(visaEntries)
        .innerJoin(countries, eq(countries.iso2, visaEntries.countryIso2))
        .where(eq(visaEntries.snapshotId, published.id))
        .orderBy(asc(countries.iso2));
      const history = await getHistory(tx, new Date(published.info.publishedAt));

      return {
        snapshot: published.info,
        countries: rows.map(({ country, entry }) => ({
          iso2: country.iso2,
          iso3: country.iso3,
          isoNumeric: country.isoNumeric,
          slug: country.slug,
          nameFa: country.nameFa,
          nameEn: country.nameEn,
          status: entry.status,
          maxStayDays: entry.maxStayDays,
          notesFa: entry.notesFa?.trim() || null,
          notesEn: entry.notesEn?.trim() || null,
          sourceUrl: entry.sourceUrl,
          verifiedAt: entry.verifiedAt?.toISOString() ?? null,
          history: history.get(country.iso2) ?? [],
        })),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/** How many countries have each status, or null when nothing is published. */
export async function getStats(db: Database, lang: Locale): Promise<StatsResponse | null> {
  const published = await getPublished(db);
  if (!published) return null;

  const rows = await db
    .select({ status: visaEntries.status, count: count() })
    .from(visaEntries)
    .where(eq(visaEntries.snapshotId, published.id))
    .groupBy(visaEntries.status);

  const counts = Object.fromEntries(
    Object.values(VisaStatus).map((status) => [
      status,
      rows.find((row) => row.status === status)?.count ?? 0,
    ]),
  ) as Record<VisaStatus, number>;

  return {
    lang,
    snapshot: published.info,
    total: rows.reduce((total, row) => total + row.count, 0),
    counts,
  };
}
