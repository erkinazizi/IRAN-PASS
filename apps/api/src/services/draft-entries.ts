import type { visaEntries } from "../db/schema";
import type { SourceEntry } from "./passport-index";

type EntryRow = typeof visaEntries.$inferSelect;
type DraftEntry = Omit<typeof visaEntries.$inferInsert, "snapshotId">;

function disagree(a: SourceEntry, b: SourceEntry): boolean {
  if (a.status !== b.status) return true;
  // Many sources leave out the maximum stay, and that is not a disagreement.
  return a.maxStayDays !== null && b.maxStayDays !== null && a.maxStayDays !== b.maxStayDays;
}

/**
 * Combines new source data with what is published.
 *
 * An admin may have corrected the published entry. It is kept unless the source itself changed
 * since then, because otherwise every import would bring the old mistake back. `verifiedAt` always
 * means that an admin checked exactly these values against these sources, so it is cleared when
 * either changes.
 */
export function buildDraftEntries(
  sourceA: readonly SourceEntry[],
  sourceB: readonly SourceEntry[] | null,
  published: readonly EntryRow[],
): DraftEntry[] {
  const previousByCountry = new Map(published.map((entry) => [entry.countryIso2, entry]));
  const sourceBByCountry = new Map(sourceB?.map((entry) => [entry.countryIso2, entry]));

  const entries = sourceA.map((a): DraftEntry => {
    const { countryIso2 } = a;
    const previous = previousByCountry.get(countryIso2);
    const b = sourceBByCountry.get(countryIso2);
    const hasConflict = b !== undefined && disagree(a, b);
    const sources = { sourceA: a.raw, sourceB: b?.raw ?? null, hasConflict };

    const sameSource = previous?.sourceA === a.raw;
    const sameState = previous?.status === a.status && previous.maxStayDays === a.maxStayDays;
    if (previous && (sameSource || sameState)) {
      const newConflict = hasConflict && (!sameSource || previous.sourceB !== b.raw);
      return {
        countryIso2,
        ...sources,
        status: previous.status,
        maxStayDays: previous.maxStayDays,
        notesFa: previous.notesFa,
        notesEn: previous.notesEn,
        sourceUrl: previous.sourceUrl,
        verifiedAt: newConflict ? null : previous.verifiedAt,
        verifiedBy: newConflict ? null : previous.verifiedBy,
      };
    }

    return {
      countryIso2,
      ...sources,
      status: a.status,
      maxStayDays: a.maxStayDays,
      // Notes about the old rules could now be wrong. The official page is still worth checking.
      sourceUrl: previous?.sourceUrl ?? null,
    };
  });

  // A country missing from the source must not disappear from the site unnoticed.
  const covered = new Set(sourceA.map(({ countryIso2 }) => countryIso2));
  for (const previous of published) {
    if (covered.has(previous.countryIso2)) continue;
    const alreadyMissing = previous.sourceA === null;
    entries.push({
      countryIso2: previous.countryIso2,
      status: previous.status,
      maxStayDays: previous.maxStayDays,
      notesFa: previous.notesFa,
      notesEn: previous.notesEn,
      sourceUrl: previous.sourceUrl,
      sourceA: null,
      sourceB: sourceBByCountry.get(previous.countryIso2)?.raw ?? null,
      hasConflict: true,
      verifiedAt: alreadyMissing ? previous.verifiedAt : null,
      verifiedBy: alreadyMissing ? previous.verifiedBy : null,
    });
  }
  return entries;
}
