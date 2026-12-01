import type { Locale } from "@iran-pass/shared";
import { format as formatGregorian } from "date-fns";
import { format as formatJalali } from "date-fns-jalali";

const NUMBER_FORMAT: Record<Locale, Intl.NumberFormat> = {
  fa: new Intl.NumberFormat("fa-IR"),
  en: new Intl.NumberFormat("en-US"),
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

const TEHRAN_DAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Tehran",
  calendar: "gregory",
  numberingSystem: "latn",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

/**
 * date-fns formats in the machine's time zone, so the server and a visitor's browser could
 * show different days and break hydration. Pin every date to its calendar day in Tehran.
 */
function toTehranDay(date: Date): Date {
  const parts = TEHRAN_DAY.formatToParts(date);
  const get = (type: "year" | "month" | "day") =>
    Number(parts.find((part) => part.type === type)?.value);
  return new Date(get("year"), get("month") - 1, get("day"), 12);
}

/** 1234 -> "۱٬۲۳۴" (fa) or "1,234" (en) */
export function formatNumber(locale: Locale, value: number): string {
  return NUMBER_FORMAT[locale].format(value);
}

/** "۱۰ آذر ۱۴۰۵" (fa, Jalali) or "Dec 1, 2026" (en, Gregorian) */
export function formatDate(locale: Locale, date: Date): string {
  const day = toTehranDay(date);
  if (locale === "en") return formatGregorian(day, "MMM d, yyyy");
  return formatJalali(day, "d MMMM yyyy").replace(
    /\d/g,
    (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit,
  );
}
