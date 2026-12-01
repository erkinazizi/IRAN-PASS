import { describe, expect, it } from "vitest";

import { COUNTRIES, slugify } from "../src/db/country-data";

const byIso2 = new Map(COUNTRIES.map((country) => [country.iso2, country]));

describe("country data", () => {
  it("covers all 249 ISO countries plus Kosovo", () => {
    expect(COUNTRIES).toHaveLength(250);
  });

  it.each(["iso2", "iso3", "nameFa", "nameEn", "slug"] as const)("has a unique %s", (field) => {
    expect(new Set(COUNTRIES.map((country) => country[field])).size).toBe(COUNTRIES.length);
  });

  it("has well-formed codes, names and slugs", () => {
    for (const country of COUNTRIES) {
      expect(country.iso2).toMatch(/^[A-Z]{2}$/);
      expect(country.iso3).toMatch(/^[A-Z]{3}$/);
      if (country.iso2 !== "XK") expect(country.isoNumeric).toMatch(/^\d{3}$/);
      expect(country.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(country.nameEn).not.toMatch(/\p{Script=Arabic}/u);
      expect(country.nameFa).not.toMatch(/[A-Za-z]/);
      // Arabic yeh and kaf look like the Persian letters but break search.
      expect(country.nameFa).not.toMatch(/[يك]/);
    }
  });

  it.each([
    ["PS", "PSE", "275", "Palestine", "فلسطین", "palestine"],
    ["TW", "TWN", "158", "Taiwan", "تایوان", "taiwan"],
    ["EH", "ESH", "732", "Western Sahara", "صحرای غربی", "western-sahara"],
    ["XK", "XKX", null, "Kosovo", "کوزوو", "kosovo"],
  ])("names %s neutrally", (iso2, iso3, isoNumeric, nameEn, nameFa, slug) => {
    expect(byIso2.get(iso2)).toEqual({
      iso2,
      iso3,
      isoNumeric,
      nameEn,
      nameFa,
      slug,
      tier: "C",
    });
  });

  it.each([
    ["Côte d'Ivoire", "cote-divoire"],
    ["Åland Islands", "aland-islands"],
    ["U.S. Virgin Islands", "us-virgin-islands"],
    ["Cocos (Keeling) Islands", "cocos-keeling-islands"],
  ])("slugifies %s", (name, slug) => {
    expect(slugify(name)).toBe(slug);
  });
});
