import { describe, expect, it } from "vitest";

import { isLocale, localeSchema, VISA_COLORS, VisaStatus, visaStatusSchema } from "./index";

describe("visa status", () => {
  it("accepts every known status and rejects anything else", () => {
    for (const status of Object.values(VisaStatus)) {
      expect(visaStatusSchema.parse(status)).toBe(status);
    }
    expect(visaStatusSchema.safeParse("visa free").success).toBe(false);
  });

  it("has a valid hex color for every status", () => {
    expect(Object.keys(VISA_COLORS).sort()).toEqual(Object.values(VisaStatus).sort());
    for (const color of Object.values(VISA_COLORS)) {
      expect(color).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});

describe("locale", () => {
  it.each(["fa", "en"])("accepts %s", (value) => {
    expect(isLocale(value)).toBe(true);
    expect(localeSchema.parse(value)).toBe(value);
  });

  it.each(["FA", "fr", "", undefined])("rejects %s", (value) => {
    expect(isLocale(value)).toBe(false);
    expect(localeSchema.safeParse(value).success).toBe(false);
  });
});
