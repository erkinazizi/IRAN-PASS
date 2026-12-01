import type { VisaStatus } from "@iran-pass/shared";

export interface DiffableEntry {
  countryIso2: string;
  status: VisaStatus;
  maxStayDays: number | null;
}

type VisaState = Omit<DiffableEntry, "countryIso2">;

export type VisaChange =
  | { type: "added"; countryIso2: string; before: null; after: VisaState }
  | { type: "removed"; countryIso2: string; before: VisaState; after: null }
  | { type: "changed"; countryIso2: string; before: VisaState; after: VisaState };

const toState = ({ status, maxStayDays }: DiffableEntry): VisaState => ({ status, maxStayDays });

/** Compares two snapshots by country. Changes are sorted by country code. */
export function diffEntries(
  previous: readonly DiffableEntry[],
  next: readonly DiffableEntry[],
): VisaChange[] {
  const before = new Map(previous.map((entry) => [entry.countryIso2, toState(entry)]));
  const after = new Map(next.map((entry) => [entry.countryIso2, toState(entry)]));
  const changes: VisaChange[] = [];

  for (const countryIso2 of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    const old = before.get(countryIso2);
    const current = after.get(countryIso2);

    if (!old && current) {
      changes.push({ type: "added", countryIso2, before: null, after: current });
    } else if (old && !current) {
      changes.push({ type: "removed", countryIso2, before: old, after: null });
    } else if (
      old &&
      current &&
      (old.status !== current.status || old.maxStayDays !== current.maxStayDays)
    ) {
      changes.push({ type: "changed", countryIso2, before: old, after: current });
    }
  }
  return changes;
}
