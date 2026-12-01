import { VisaStatus } from "@iran-pass/shared";

export type NormalizedRequirement =
  | { kind: "entry"; status: VisaStatus; maxStayDays: number | null }
  /** "-1": the destination is the passport's own country. */
  | { kind: "own-country" };

const STATUS_BY_TEXT: ReadonlyMap<string, VisaStatus> = new Map([
  ["visa free", VisaStatus.VISA_FREE],
  ["visa on arrival", VisaStatus.VISA_ON_ARRIVAL],
  ["e-visa", VisaStatus.E_VISA],
  ["eta", VisaStatus.ETA],
  ["visa required", VisaStatus.VISA_REQUIRED],
  ["no admission", VisaStatus.NO_ADMISSION],
]);

const MAX_PLAUSIBLE_STAY_DAYS = 366;

/**
 * Converts a passport-index Requirement value. Anything unrecognized becomes UNKNOWN, never a
 * guess, so the admin has to look at it.
 */
export function normalizeRequirement(raw: string): NormalizedRequirement {
  const value = raw.trim().toLowerCase();
  if (value === "-1") return { kind: "own-country" };

  if (/^\d+$/.test(value)) {
    const days = Number(value);
    return days >= 1 && days <= MAX_PLAUSIBLE_STAY_DAYS
      ? { kind: "entry", status: VisaStatus.VISA_FREE, maxStayDays: days }
      : { kind: "entry", status: VisaStatus.UNKNOWN, maxStayDays: null };
  }

  return {
    kind: "entry",
    status: STATUS_BY_TEXT.get(value) ?? VisaStatus.UNKNOWN,
    maxStayDays: null,
  };
}
