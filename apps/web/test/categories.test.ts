import { VISA_COLORS, VisaStatus } from "@iran-pass/shared";
import { describe, expect, it } from "vitest";

import {
  categoryOf,
  countByGroup,
  isStatusGroup,
  matchesFilter,
  STATUS_GROUPS,
} from "~/lib/categories";
import { CATEGORY_VISUALS } from "~/lib/category-visuals";
import { buildPlaces } from "~/lib/places";

import { visaCountries } from "./fixtures/api";

describe("categories", () => {
  it.each(Object.values(VisaStatus))("%s is drawn in its own status color", (status) => {
    expect(CATEGORY_VISUALS[categoryOf({ status })].color).toBe(VISA_COLORS[status]);
  });

  it("gives every category its own color, pattern and icon", () => {
    const visuals = Object.values(CATEGORY_VISUALS);
    for (const key of ["color", "pattern", "icon"] as const) {
      expect(new Set(visuals.map((visual) => visual[key])).size).toBe(visuals.length);
    }
  });
});

describe("filtering", () => {
  const home = { status: null };

  it("matches everything without a filter", () => {
    expect(matchesFilter({ status: VisaStatus.VISA_FREE }, null)).toBe(true);
    expect(matchesFilter(home, null)).toBe(true);
    expect(matchesFilter(null, null)).toBe(true);
  });

  it("groups e-visa and ETA as online", () => {
    expect(matchesFilter({ status: VisaStatus.E_VISA }, "online")).toBe(true);
    expect(matchesFilter({ status: VisaStatus.ETA }, "online")).toBe(true);
    expect(matchesFilter({ status: VisaStatus.VISA_ON_ARRIVAL }, "online")).toBe(false);
  });

  it("never matches the home country, and treats unmatched shapes as no data", () => {
    for (const group of STATUS_GROUPS) expect(matchesFilter(home, group)).toBe(false);
    expect(matchesFilter(null, "unknown")).toBe(true);
    expect(matchesFilter(null, "required")).toBe(false);
  });

  it("counts every place except the home country", () => {
    const places = buildPlaces("en", visaCountries("en"));
    const total = Object.values(countByGroup(places)).reduce((sum, count) => sum + count, 0);
    expect(total).toBe(places.length - 1);
  });

  it("rejects unknown filter values from the URL", () => {
    expect(isStatusGroup("online")).toBe(true);
    expect(isStatusGroup("toString")).toBe(false);
    expect(isStatusGroup(null)).toBe(false);
  });
});
