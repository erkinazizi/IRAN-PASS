import { type Locale, LOCALE_DIRECTION } from "@iran-pass/shared";

/**
 * A horizontal offset toward the end of the line. Things slide in from there: from the left in
 * Persian and from the right in English.
 */
export function inlineEndOffset(locale: Locale, distance: number): number {
  return LOCALE_DIRECTION[locale] === "rtl" ? -distance : distance;
}
