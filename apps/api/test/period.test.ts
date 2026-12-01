import { expect, it } from "vitest";

import { getPeriods } from "../src/services/period";

it.each([
  ["2026-12-01T08:00:00Z", "1405-09", "2026-12"],
  // Nowruz 1406 is 21 March 2027.
  ["2027-03-20T12:00:00Z", "1405-12", "2027-03"],
  ["2027-03-21T12:00:00Z", "1406-01", "2027-03"],
  // Already the next month in Tehran (UTC+3:30), not yet in UTC.
  ["2026-11-30T21:00:00Z", "1405-09", "2026-12"],
])("%s is %s / %s", (date, periodJalali, periodGregorian) => {
  expect(getPeriods(new Date(date))).toEqual({ periodJalali, periodGregorian });
});
