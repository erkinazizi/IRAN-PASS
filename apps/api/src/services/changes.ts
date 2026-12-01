import type {
  ChangesListResponse,
  ChangesResponse,
  Locale,
  VisaExportChanges,
  VisaHistoryItem,
} from "@iran-pass/shared";
import { and, asc, eq, isNotNull, ne } from "drizzle-orm";

import { countries, snapshots, visaEntries } from "../db/schema";
import { type DiffableEntry, diffEntries } from "./diff";
import type { DatabaseOrTransaction } from "./snapshots";

export interface PublishedChanges {
  /** Newest first. */
  changes: VisaExportChanges[];
  /** When each country's status or maximum stay changed, oldest first. */
  history: Map<string, VisaHistoryItem[]>;
}

/**
 * Compares every published snapshot with the one before it. Archived snapshots count if they were
 * published. Drafts never do, whether open or discarded.
 */
export async function getPublishedChanges(db: DatabaseOrTransaction): Promise<PublishedChanges> {
  const published = await db
    .select()
    .from(snapshots)
    .where(and(ne(snapshots.status, "DRAFT"), isNotNull(snapshots.publishedAt)))
    .orderBy(asc(snapshots.publishedAt), asc(snapshots.id));
  const rows = await db
    .select({
      snapshotId: visaEntries.snapshotId,
      countryIso2: visaEntries.countryIso2,
      status: visaEntries.status,
      maxStayDays: visaEntries.maxStayDays,
    })
    .from(visaEntries)
    .innerJoin(snapshots, eq(snapshots.id, visaEntries.snapshotId))
    .where(and(ne(snapshots.status, "DRAFT"), isNotNull(snapshots.publishedAt)));
  const countryByIso2 = new Map(
    (await db.select().from(countries)).map((country) => [country.iso2, country]),
  );

  const entriesBySnapshot = new Map<number, DiffableEntry[]>();
  for (const { snapshotId, ...entry } of rows) {
    const entries = entriesBySnapshot.get(snapshotId) ?? [];
    entriesBySnapshot.set(snapshotId, entries);
    entries.push(entry);
  }
  const pagesPerPeriod = new Map<string, number>();
  function createSlug(period: string): string {
    const number = (pagesPerPeriod.get(period) ?? 0) + 1;
    pagesPerPeriod.set(period, number);
    return number === 1 ? period : `${period}-${number}`;
  }

  const changes: VisaExportChanges[] = [];
  const history = new Map<string, VisaHistoryItem[]>();
  let previous: DiffableEntry[] | null = null;

  for (const { id, publishedAt, ...snapshot } of published) {
    if (!publishedAt) continue;
    const { periodJalali, periodGregorian } = snapshot;
    const current: DiffableEntry[] = entriesBySnapshot.get(id) ?? [];
    const differences = diffEntries(previous ?? [], current);

    for (const { countryIso2, after } of differences) {
      if (!after) continue;
      const items = history.get(countryIso2) ?? [];
      history.set(countryIso2, items);
      items.push({
        periodJalali,
        periodGregorian,
        publishedAt: publishedAt.toISOString(),
        ...after,
      });
    }

    if (previous) {
      changes.push({
        slugFa: createSlug(periodJalali),
        slugEn: createSlug(periodGregorian),
        publishedAt: publishedAt.toISOString(),
        summaryFa: snapshot.summaryFa?.trim() || null,
        summaryEn: snapshot.summaryEn?.trim() || null,
        items: differences.flatMap(({ countryIso2, before, after }) => {
          const country = countryByIso2.get(countryIso2);
          if (!country) return [];
          const { iso2, slug, nameFa, nameEn } = country;
          return [{ iso2, slug, nameFa, nameEn, before, after }];
        }),
      });
    }
    previous = current;
  }
  return { changes: changes.reverse(), history };
}

const slugFor = (page: VisaExportChanges, lang: Locale) =>
  lang === "fa" ? page.slugFa : page.slugEn;

export async function listChanges(
  db: DatabaseOrTransaction,
  lang: Locale,
): Promise<ChangesListResponse> {
  const { changes } = await getPublishedChanges(db);
  return {
    lang,
    changes: changes.map((page) => ({
      slug: slugFor(page, lang),
      publishedAt: page.publishedAt,
      changeCount: page.items.length,
    })),
  };
}

/** Accepts both calendars in either language. Their years are centuries apart. */
export async function getChanges(
  db: DatabaseOrTransaction,
  period: string,
  lang: Locale,
): Promise<ChangesResponse | null> {
  const { changes } = await getPublishedChanges(db);
  const page = changes.find(({ slugFa, slugEn }) => slugFa === period || slugEn === period);
  if (!page) return null;
  return {
    lang,
    slug: slugFor(page, lang),
    publishedAt: page.publishedAt,
    changeCount: page.items.length,
    // Never falls back to the other language.
    summary: lang === "fa" ? page.summaryFa : page.summaryEn,
    items: page.items.map(({ iso2, slug, nameFa, nameEn, before, after }) => ({
      iso2,
      slug,
      name: lang === "fa" ? nameFa : nameEn,
      before,
      after,
    })),
  };
}
