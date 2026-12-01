import type { Place } from "./places";

const ARABIC_TO_PERSIAN: Record<string, string> = {
  ي: "ی",
  ى: "ی",
  ك: "ک",
  ة: "ه",
  ە: "ه",
};

/**
 * Makes spellings comparable: ignores case, accents, Persian/Arabic letter variants (ي/ی, ك/ک,
 * آ/ا, ۀ/ه), diacritics, kashida, ZWNJ and other invisible characters, and punctuation.
 * Words stay separated by single spaces.
 */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}ـء'’]/gu, "")
    .replace(/[يىكةە]/g, (letter) => ARABIC_TO_PERSIAN[letter] ?? letter)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Lower is better, null is no match. Spaces are optional: "سومالی لند" matches "سومالی‌لند". */
function rankKey(key: string, query: string, compactQuery: string): number | null {
  const compactKey = key.replaceAll(" ", "");
  if (compactKey === compactQuery) return 0;
  if (compactKey.startsWith(compactQuery)) return 1;
  if (` ${key}`.includes(` ${query}`)) return 2;
  if (compactKey.includes(compactQuery)) return 3;
  return null;
}

/** Places matching the query in either language, best first, then in their given order. */
export function searchPlaces(places: readonly Place[], text: string, limit = 8): Place[] {
  const query = normalizeForSearch(text);
  if (!query) return [];
  const compactQuery = query.replaceAll(" ", "");

  return places
    .flatMap((place) => {
      const ranks = place.searchKeys
        .map((key) => rankKey(key, query, compactQuery))
        .filter((rank) => rank !== null);
      return ranks.length ? [{ place, rank: Math.min(...ranks) }] : [];
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ place }) => place);
}
