import type { Locale } from "@iran-pass/shared";

// Static hosts serve prerendered pages with a trailing slash and redirect the address without it,
// so canonical URLs, the sitemap and links to these pages use the slash.

export function homePath(locale: Locale): string {
  return `/${locale}/`;
}

export function countriesPath(locale: Locale): string {
  return `/${locale}/countries/`;
}

export function countryPath(locale: Locale, slug: string): string {
  return `/${locale}/country/${slug}/`;
}

export function changesListPath(locale: Locale): string {
  return `/${locale}/changes/`;
}

export function forAgenciesPath(locale: Locale): string {
  return `/${locale}/for-agencies/`;
}

/** Not prerendered, so it has no trailing slash. */
export function agencyPath(locale: Locale, page?: "profile" | "buy" | "payments"): string {
  return page ? `/${locale}/agency/${page}` : `/${locale}/agency`;
}

/** The slug is different in each language: "1405-09" (fa) and "2026-12" (en). */
export function changesPath(locale: Locale, slug: string): string {
  return `/${locale}/changes/${slug}/`;
}

/** Share image for a country, or for every other page. */
export function shareImagePath(locale: Locale, slug?: string): string {
  return slug ? `/og/${locale}/country/${slug}.png` : `/og/${locale}/site.png`;
}

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

const LOCAL_SITE_URL = "http://localhost:5173";

/** The site's origin. Null if none is configured, so search engines must be kept out. */
export function parseSiteUrl(value: string | undefined): string | null {
  if (!value) return null;
  const { origin, protocol } = new URL(value);
  if (protocol !== "https:" && protocol !== "http:") {
    throw new Error(`VITE_SITE_URL must start with https:// or http://: ${value}`);
  }
  return origin;
}

/** Absolute URLs need some origin, even in development. */
export function absoluteUrl(path: string, siteUrl: string | null): string {
  return (siteUrl ?? LOCAL_SITE_URL) + path;
}
