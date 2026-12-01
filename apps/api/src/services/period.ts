const formatters = {
  jalali: tehranMonth("persian"),
  gregorian: tehranMonth("gregory"),
};

function tehranMonth(calendar: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    calendar,
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
  });
}

function formatPeriod(formatter: Intl.DateTimeFormat, date: Date): string {
  const parts = formatter.formatToParts(date);
  const get = (type: "year" | "month") => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}`;
}

/** The month in Tehran, e.g. { periodJalali: "1405-09", periodGregorian: "2026-12" }. */
export function getPeriods(date: Date): { periodJalali: string; periodGregorian: string } {
  return {
    periodJalali: formatPeriod(formatters.jalali, date),
    periodGregorian: formatPeriod(formatters.gregorian, date),
  };
}
