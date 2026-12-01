import type { AdminEntry } from "@iran-pass/shared";

/** The same as VERIFICATION_MAX_AGE_DAYS in the API's schemas, without loading zod here. */
const MAX_AGE_MS = 60 * 24 * 60 * 60 * 1000;

export const ENTRY_FILTERS = ["review", "changed", "conflict", "stale", "all"] as const;
export type EntryFilter = (typeof ENTRY_FILTERS)[number];

/** Never verified, or too long ago (PLAN.md section 4.3). */
export function isStale({ verifiedAt }: Pick<AdminEntry, "verifiedAt">, now: Date): boolean {
  return verifiedAt === null || now.getTime() - Date.parse(verifiedAt) > MAX_AGE_MS;
}

export function matchesEntryFilter(entry: AdminEntry, filter: EntryFilter, now: Date): boolean {
  switch (filter) {
    case "review":
      return entry.needsReview;
    case "changed":
      return entry.isChanged;
    case "conflict":
      return entry.hasConflict;
    case "stale":
      return isStale(entry, now);
    case "all":
      return true;
  }
}

export function hasOneNote({ notesFa, notesEn }: Pick<AdminEntry, "notesFa" | "notesEn">) {
  return Boolean(notesFa) !== Boolean(notesEn);
}
