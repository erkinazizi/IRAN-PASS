import type { Locale, SnapshotInfo } from "@iran-pass/shared";
import { format as formatGregorian } from "date-fns";
import { format as formatJalali } from "date-fns-jalali";

const NUMBER_FORMAT: Record<Locale, Intl.NumberFormat> = {
  fa: new Intl.NumberFormat("fa-IR"),
  en: new Intl.NumberFormat("en-US"),
};

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function toPersianDigits(text: string): string {
  return text.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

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

/** The snapshot's year: "۱۴۰۵" (fa, Jalali) or "2026" (en, Gregorian), without a separator. */
export function formatSnapshotYear(locale: Locale, snapshot: SnapshotInfo): string {
  if (locale === "en") return snapshot.periodGregorian.slice(0, 4);
  return toPersianDigits(snapshot.periodJalali.slice(0, 4));
}

/** "۱۰ آذر ۱۴۰۵" (fa, Jalali) or "Dec 1, 2026" (en, Gregorian) */
export function formatDate(locale: Locale, date: Date): string {
  const day = toTehranDay(date);
  if (locale === "en") return formatGregorian(day, "MMM d, yyyy");
  return toPersianDigits(formatJalali(day, "d MMMM yyyy"));
}
