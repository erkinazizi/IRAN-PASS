import { describe, expect, it } from "vitest";

import { formatDate, formatNumber } from "~/i18n/format";
import { parseLocaleCookie, serializeLocaleCookie } from "~/i18n/locale-cookie";
import { localeFromPathname, switchLocalePath } from "~/i18n/locale-path";
import { parseAcceptLanguage, resolveLocale } from "~/i18n/resolve-locale";

describe("localeFromPathname", () => {
  it.each([
    ["/fa", "fa"],
    ["/en", "en"],
    ["/en/country/georgia", "en"],
    ["/", "fa"],
    ["/english", "fa"],
  ])("%s -> %s", (pathname, expected) => {
    expect(localeFromPathname(pathname)).toBe(expected);
  });
});

describe("switchLocalePath", () => {
  it.each([
    ["/fa", "en", "/en"],
    ["/fa/", "en", "/en"],
    ["/fa/country/georgia/", "en", "/en/country/georgia"],
    ["/fa/country/georgia", "en", "/en/country/georgia"],
    ["/en/country/georgia", "fa", "/fa/country/georgia"],
    ["/en/changes/en", "fa", "/fa/changes/en"],
    ["/", "en", "/en"],
    ["/unknown/page", "en", "/en/unknown/page"],
  ] as const)("%s to %s -> %s", (pathname, target, expected) => {
    expect(switchLocalePath(pathname, target)).toBe(expected);
  });
});

describe("locale cookie", () => {
  it("round-trips among other cookies", () => {
    const [pair] = serializeLocaleCookie("en", false).split(";");
    expect(parseLocaleCookie(`a=1; ${pair}; mylocale=fa`)).toBe("en");
  });

  it("ignores missing and unsupported values", () => {
    expect(parseLocaleCookie(null)).toBeNull();
    expect(parseLocaleCookie("locale=fr")).toBeNull();
  });

  it("is Secure only when asked", () => {
    expect(serializeLocaleCookie("fa", true)).toMatch(/; Secure$/);
    expect(serializeLocaleCookie("fa", false)).not.toContain("Secure");
  });
});

describe("parseAcceptLanguage", () => {
  it.each([
    ["en-US,en;q=0.9,fa;q=0.8", "en"],
    ["fa-IR,fa;q=0.9,en;q=0.8", "fa"],
    ["tr,fa;q=0.5,en;q=0.7", "en"],
    ["EN", "en"],
    ["en;q=0, fa;q=0.1", "fa"],
    ["en;q=oops", null],
    ["tr,de;q=0.9", null],
    ["*", null],
    ["", null],
    [null, null],
  ])("%s -> %s", (header, expected) => {
    expect(parseAcceptLanguage(header)).toBe(expected);
  });
});

describe("resolveLocale", () => {
  it("prefers the cookie, then Accept-Language, then Persian", () => {
    expect(resolveLocale("locale=fa", "en")).toBe("fa");
    expect(resolveLocale("locale=fr", "en")).toBe("en");
    expect(resolveLocale(null, "en")).toBe("en");
    expect(resolveLocale(null, "de")).toBe("fa");
    expect(resolveLocale(null, null)).toBe("fa");
  });
});

describe("formatting", () => {
  it("uses Persian digits in fa and Latin digits in en", () => {
    expect(formatNumber("fa", 1234)).toBe("۱٬۲۳۴");
    expect(formatNumber("en", 1234)).toBe("1,234");
  });

  it("uses Jalali dates in fa and Gregorian dates in en", () => {
    const date = new Date("2026-12-01T12:00:00Z");
    expect(formatDate("fa", date)).toBe("۱۰ آذر ۱۴۰۵");
    expect(formatDate("en", date)).toBe("Dec 1, 2026");
  });

  it("uses the calendar day in Tehran (UTC+3:30)", () => {
    expect(formatDate("en", new Date("2026-12-01T20:29:00Z"))).toBe("Dec 1, 2026");
    expect(formatDate("en", new Date("2026-12-01T20:31:00Z"))).toBe("Dec 2, 2026");
  });
});
