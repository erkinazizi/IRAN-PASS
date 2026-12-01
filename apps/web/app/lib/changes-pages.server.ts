import type { Locale, VisaExportChanges, VisaExportResponse } from "@iran-pass/shared";

import type { ChangeItem } from "~/components/ui/change-list";

import { changesPath } from "./site-paths";

type SiteChanges = Pick<VisaExportResponse, "changes">;

/** Everything on a changes page, in one language only. */
export interface ChangesPageData {
  slug: string;
  publishedAt: string;
  summary: string | null;
  items: ChangeItem[];
  /** The months have different names in the two calendars, so the addresses differ too. */
  paths: Record<Locale, string>;
}

const slugFor = (page: VisaExportChanges, locale: Locale) =>
  locale === "fa" ? page.slugFa : page.slugEn;

/** Newest first. */
export function listChanges({ changes }: SiteChanges, locale: Locale) {
  return changes.map((page) => ({
    slug: slugFor(page, locale),
    publishedAt: page.publishedAt,
    changeCount: page.items.length,
  }));
}

/** Finds a page by its period in either calendar. */
export function getChangesPage(
  { changes }: SiteChanges,
  locale: Locale,
  period: string,
): ChangesPageData | null {
  const page = changes.find(({ slugFa, slugEn }) => slugFa === period || slugEn === period);
  if (!page) return null;
  return {
    slug: slugFor(page, locale),
    publishedAt: page.publishedAt,
    // Never falls back to the other language.
    summary: locale === "fa" ? page.summaryFa : page.summaryEn,
    items: page.items.map(({ iso2, slug, nameFa, nameEn, before, after }) => ({
      iso2,
      slug,
      name: locale === "fa" ? nameFa : nameEn,
      before,
      after,
    })),
    paths: { fa: changesPath("fa", page.slugFa), en: changesPath("en", page.slugEn) },
  };
}
