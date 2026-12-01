import { describe, expect, it } from "vitest";

import { compareLocales } from "../scripts/compare-locales";

describe("compareLocales", () => {
  it("passes when nested keys match", () => {
    expect(compareLocales({ fa: { a: { b: "سلام" } }, en: { a: { b: "Hi" } } })).toEqual([]);
  });

  it("reports keys missing from either side", () => {
    expect(compareLocales({ fa: { a: { b: "x" } }, en: { a: { c: "x" } } })).toEqual([
      'en: missing key "a.b"',
      'fa: missing key "a.c"',
    ]);
  });

  it("reports a key that is a message in one language and a group in the other", () => {
    expect(compareLocales({ fa: { a: "x" }, en: { a: { b: "x" } } })).toHaveLength(2);
  });

  it("reports empty messages", () => {
    expect(compareLocales({ fa: { a: " " }, en: { a: "x" } })).toEqual([
      'fa: empty message for "a"',
    ]);
  });

  it("reports placeholder mismatches", () => {
    const problems = compareLocales({ fa: { a: "{{count}} روز" }, en: { a: "{{days}} days" } });
    expect(problems).toEqual(['"a": placeholders differ between languages']);
  });
});
