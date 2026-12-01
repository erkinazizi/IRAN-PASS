import { DEFAULT_LOCALE, isLocale, type Locale } from "@iran-pass/shared";

/** Language of a URL path, or the default when it has no language prefix (e.g. a 404). */
export function localeFromPathname(pathname: string): Locale {
  const segment = pathname.split("/")[1];
  return isLocale(segment) ? segment : DEFAULT_LOCALE;
}

/**
 * The same page in another language: /fa/country/georgia -> /en/country/georgia
 *
 * Trailing slashes are dropped: static hosts serve prerendered pages at "/fa/" but the HTML was
 * rendered for "/fa", so keeping the slash would cause a hydration mismatch.
 */
export function switchLocalePath(pathname: string, target: Locale): string {
  const segments = pathname.split("/").filter(Boolean);
  if (isLocale(segments[0])) segments.shift();
  return `/${[target, ...segments].join("/")}`;
}
