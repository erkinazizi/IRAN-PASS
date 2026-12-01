import type { Locale, SnapshotInfo } from "@iran-pass/shared";
import { format as formatGregorian } from "date-fns";
import { format as formatJalali, newDate } from "date-fns-jalali";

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

/**
 * A changes page's period: "آذر ۱۴۰۵" (fa, from "1405-09") or "December 2026" (en, from "2026-12").
 * The number after a third part tells apart two publications in one month: "December 2026 (2)".
 */
export function formatPeriod(locale: Locale, slug: string): string {
  const [year = "", month = "", number] = slug.split("-");
  const suffix = number ? ` (${formatNumber(locale, Number(number))})` : "";
  const monthIndex = Number(month) - 1;
  if (locale === "en") {
    return formatGregorian(new Date(Number(year), monthIndex, 1), "MMMM yyyy") + suffix;
  }
  const date = newDate(Number(year), monthIndex, 1);
  return toPersianDigits(formatJalali(date, "MMMM yyyy")) + suffix;
}

const TEHRAN_TIME: Record<Locale, Intl.DateTimeFormat> = {
  fa: tehranTime("fa-IR"),
  en: tehranTime("en-GB"),
};

function tehranTime(locale: string) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

/** The time in Tehran: "۱۴:۳۰" (fa) or "14:30" (en) */
export function formatTime(locale: Locale, date: Date): string {
  return TEHRAN_TIME[locale].format(date);
}

/** 0.125 -> "۱۲٫۵٪" (fa) or "12.5%" (en) */
export function formatPercent(locale: Locale, value: number): string {
  return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(value);
}

/** "۱۰ آذر ۱۴۰۵" (fa, Jalali) or "Dec 1, 2026" (en, Gregorian) */
export function formatDate(locale: Locale, date: Date): string {
  const day = toTehranDay(date);
  if (locale === "en") return formatGregorian(day, "MMM d, yyyy");
  return toPersianDigits(formatJalali(day, "d MMMM yyyy"));
}
