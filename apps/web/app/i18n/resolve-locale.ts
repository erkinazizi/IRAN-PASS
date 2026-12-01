import { DEFAULT_LOCALE, isLocale, type Locale } from "@iran-pass/shared";

import { parseLocaleCookie } from "./locale-cookie";

/** The supported language the browser prefers most, e.g. "en-US,en;q=0.9,fa;q=0.8" -> "en". */
export function parseAcceptLanguage(header: string | null): Locale | null {
  let best: Locale | null = null;
  let bestQuality = 0;

  for (const entry of header?.split(",") ?? []) {
    const [tag = "", ...params] = entry.split(";").map((part) => part.trim().toLowerCase());
    const language = tag.split("-")[0];
    const q = params.find((param) => param.startsWith("q="));
    const quality = q ? Number(q.slice(2)) : 1;

    // Strictly greater: on a tie the language listed first wins. NaN and q=0 never match.
    if (isLocale(language) && quality > bestQuality) {
      best = language;
      bestQuality = quality;
    }
  }

  return best;
}

/** Saved choice first, then the browser's preference, then the default language. */
export function resolveLocale(cookie: string | null, acceptLanguage: string | null): Locale {
  return parseLocaleCookie(cookie) ?? parseAcceptLanguage(acceptLanguage) ?? DEFAULT_LOCALE;
}
