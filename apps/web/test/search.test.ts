import { describe, expect, it } from "vitest";

import { buildPlaces } from "~/lib/places";
import { normalizeForSearch, searchPlaces } from "~/lib/search";

import { visaCountries } from "./fixtures/api";

const persianPlaces = buildPlaces("fa", visaCountries("fa"), visaCountries("en"));
const englishPlaces = buildPlaces("en", visaCountries("en"), visaCountries("fa"));
const ids = (places: typeof englishPlaces, text: string) =>
  searchPlaces(places, text).map(({ id }) => id);

describe("normalizeForSearch", () => {
  it.each([
    ["Arabic yeh and kaf", "تركيه عربي", "ترکیه عربی"],
    ["alef maksura", "ليبى", "لیبی"],
    ["alef variants", "آلمان أردن إيران", "المان اردن ایران"],
    ["heh variants", "منطقۀ سورة", "منطقه سوره"],
    ["hamza on a letter", "آمریکائی", "امریکایی"],
    ["diacritics and kashida", "ایـــرانِ", "ایران"],
    ["zero-width non-joiner", "سومالی‌لند", "سومالیلند"],
    ["direction marks", "‏ایران‎", "ایران"],
    ["Latin case, accents and apostrophes", "Côte d’Ivoire", "cote divoire"],
    ["punctuation and spaces", "  Guinea-Bissau ", "guinea bissau"],
  ])("%s", (_, text, expected) => {
    expect(normalizeForSearch(text)).toBe(expected);
  });
});

describe.each([
  ["Persian", persianPlaces],
  ["English", englishPlaces],
])("searching on the %s page", (_, places) => {
  it.each([
    ["گرجستان", "GE"],
    ["Georgia", "GE"],
    ["geor", "GE"],
    ["تركيه", "TR"],
    ["المان", "DE"],
    ["cote d'ivoire", "CI"],
    ["سومالی لند", "somaliland"],
    ["سومالیلند", "somaliland"],
    ["northern cyprus", "northern-cyprus"],
    ["Greenland", "GL"],
    ["گرينلند", "GL"],
    ["ایران", "IR"],
    ["Iran", "IR"],
    ["SGP", "SG"],
  ])("%s finds %s first", (text, id) => {
    expect(ids(places, text)[0]).toBe(id);
  });
});

describe("searchPlaces", () => {
  it("ranks whole names, then beginnings, then words, then anything else", () => {
    expect(ids(englishPlaces, "niger").slice(0, 2)).toEqual(["NE", "NG"]);
    const oman = ids(englishPlaces, "oman");
    expect(oman[0]).toBe("OM");
    expect(oman).toContain("RO");
    const korea = ids(englishPlaces, "korea");
    expect(korea).toEqual(expect.arrayContaining(["KP", "KR"]));
  });

  it("returns names in the page's language only", () => {
    for (const { name } of englishPlaces) expect(name).not.toMatch(/\p{Script=Arabic}/u);
    for (const { name } of persianPlaces) expect(name).toMatch(/\p{Script=Arabic}/u);
  });

  it("still searches the page's language when the other one is unavailable", () => {
    const places = buildPlaces("en", visaCountries("en"));
    expect(ids(places, "Georgia")[0]).toBe("GE");
    expect(ids(places, "گرجستان")).toEqual([]);
  });

  it("finds nothing for empty input or no match, and limits results", () => {
    expect(ids(englishPlaces, " ‌-")).toEqual([]);
    expect(ids(englishPlaces, "zzzz")).toEqual([]);
    expect(ids(englishPlaces, "a")).toHaveLength(8);
  });
});
