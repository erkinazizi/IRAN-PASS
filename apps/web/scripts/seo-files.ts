import { DEFAULT_LOCALE, type Locale, LOCALES, type VisaExportResponse } from "@iran-pass/shared";

import {
  absoluteUrl,
  changesListPath,
  changesPath,
  countriesPath,
  countryPath,
  homePath,
} from "../app/lib/site-paths";

type PagePath = (locale: Locale) => string;

/** Every page for search engines, as a function that gives its path in each language. */
export function listPages({ countries, changes }: VisaExportResponse): PagePath[] {
  return [
    homePath,
    countriesPath,
    changesListPath,
    ...changes.map(
      ({ slugFa, slugEn }): PagePath =>
        (locale) =>
          changesPath(locale, locale === "fa" ? slugFa : slugEn),
    ),
    ...countries.map(
      ({ slug }): PagePath =>
        (locale) =>
          countryPath(locale, slug),
    ),
  ];
}

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function buildSitemap(siteData: VisaExportResponse, siteUrl: string | null): string {
  const lastModified = siteData.snapshot.publishedAt.slice(0, 10);
  const urls = listPages(siteData).flatMap((page) => {
    const url = (locale: Locale) => escapeXml(absoluteUrl(page(locale), siteUrl));
    const alternates = [
      ...LOCALES.map((locale) => [locale, url(locale)]),
      ["x-default", url(DEFAULT_LOCALE)],
    ].map(
      ([language, href]) =>
        `    <xhtml:link rel="alternate" hreflang="${language}" href="${href}"/>`,
    );
    return LOCALES.map((locale) =>
      [
        "  <url>",
        `    <loc>${url(locale)}</loc>`,
        `    <lastmod>${lastModified}</lastmod>`,
        ...alternates,
        "  </url>",
      ].join("\n"),
    );
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

/** Without a real site URL, every canonical URL would be wrong, so nothing may be crawled. */
export function buildRobots(siteUrl: string | null): string {
  if (!siteUrl) return "User-agent: *\nDisallow: /\n";
  return `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${absoluteUrl("/sitemap.xml", siteUrl)}\n`;
}
