export const LOCALES = ["fa", "en"] as const;

export type Locale = (typeof LOCALES)[number];
export type Direction = "rtl" | "ltr";

export const DEFAULT_LOCALE: Locale = "fa";

export const LOCALE_DIRECTION: Record<Locale, Direction> = {
  fa: "rtl",
  en: "ltr",
};

export function isLocale(value: unknown): value is Locale {
  return (LOCALES as readonly unknown[]).includes(value);
}
