import { type Locale, type VisaExportResponse, visaStatusSchema } from "@iran-pass/shared";
import { z } from "zod";

import { getChangesPage } from "~/lib/changes-pages.server";

export const COMPOSITION_ID = "VisaChanges";
export const FPS = 30;
export const VIDEO_SIZE = { width: 1080, height: 1920 };

/** They add up to 15 seconds, however many changes there are. */
export const SECONDS = { intro: 3, changes: 9, outro: 3 };
export const DURATION_SECONDS = SECONDS.intro + SECONDS.changes + SECONDS.outro;

const ITEMS_PER_PAGE = 3;
/** More would be too fast to read. The end of the video says how many are left. */
export const MAX_ITEMS = 2 * ITEMS_PER_PAGE;

const stateSchema = z
  .object({ status: visaStatusSchema, maxStayDays: z.int().positive().nullable() })
  .nullable();

/** Everything in the video, in one language only. */
export const videoPropsSchema = z.object({
  lang: z.enum(["fa", "en"]),
  /** In the language's own calendar, e.g. "1405-09" or "2026-12". */
  period: z.string(),
  items: z
    .array(
      z.object({ iso2: z.string(), name: z.string(), before: stateSchema, after: stateSchema }),
    )
    .min(1)
    .max(MAX_ITEMS),
  /** How many changes are not in the video. */
  moreCount: z.int().nonnegative(),
  /** Such as "example.com". Null until the site has an address. */
  siteHost: z.string().nullable(),
});

export type VideoProps = z.infer<typeof videoPropsSchema>;
export type VideoItem = VideoProps["items"][number];

/** A problem that the person running a command can fix. */
export class VideoDataError extends Error {}

/**
 * The newest published changes, or those of a period in either calendar. Never makes up a video
 * without changes, or goes back to an older month by itself.
 */
export function findChanges(siteData: VisaExportResponse, lang: Locale, period?: string) {
  const slug = period ?? siteData.changes[0]?.slugEn;
  if (!slug) {
    throw new VideoDataError(
      "No changes have been published yet: the first snapshot has nothing to be compared with.",
    );
  }
  const page = getChangesPage(siteData, lang, slug);
  if (!page) throw new VideoDataError(`No changes were published for ${slug}.`);
  if (page.items.length === 0) throw new VideoDataError(`Nothing changed in ${page.slug}.`);
  return page;
}

export function buildVideoProps(
  siteData: VisaExportResponse,
  lang: Locale,
  siteUrl: string | null,
  period?: string,
): VideoProps {
  const page = findChanges(siteData, lang, period);
  return {
    lang,
    period: page.slug,
    items: page.items
      .slice(0, MAX_ITEMS)
      .map(({ iso2, name, before, after }) => ({ iso2, name, before, after })),
    moreCount: Math.max(0, page.items.length - MAX_ITEMS),
    siteHost: siteUrl && new URL(siteUrl).host,
  };
}

/** Splits the changes into screens of similar size: four are 2 + 2, and not 3 + 1. */
export function paginate(items: readonly VideoItem[]): VideoItem[][] {
  const pageCount = Math.ceil(items.length / ITEMS_PER_PAGE);
  const size = Math.ceil(items.length / pageCount);
  return Array.from({ length: pageCount }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}
