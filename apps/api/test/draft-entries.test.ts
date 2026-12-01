import { VisaStatus } from "@iran-pass/shared";
import { describe, expect, it } from "vitest";

import type { visaEntries } from "../src/db/schema";
import { buildDraftEntries } from "../src/services/draft-entries";
import type { SourceEntry } from "../src/services/passport-index";

type EntryRow = typeof visaEntries.$inferSelect;

const verifiedAt = new Date("2026-11-01T00:00:00Z");

function source(raw: string, status: VisaStatus, maxStayDays: number | null = null): SourceEntry {
  return { countryIso2: "GE", raw, status, maxStayDays };
}

const visaFree = source("45", VisaStatus.VISA_FREE, 45);
const eVisa = source("e-visa", VisaStatus.E_VISA);

/** Checked by an admin, and the same as the source says. */
const published: EntryRow = {
  id: 1,
  snapshotId: 1,
  countryIso2: "GE",
  status: VisaStatus.VISA_FREE,
  maxStayDays: 45,
  notesFa: "یادداشت",
  notesEn: "Note",
  sourceUrl: "https://example.com",
  sourceA: "45",
  sourceB: null,
  hasConflict: false,
  verifiedAt,
  verifiedBy: 7,
};

function build(a: SourceEntry[], b: SourceEntry[] | null, previous: EntryRow[]) {
  const [entry] = buildDraftEntries(a, b, previous);
  return entry;
}

describe("buildDraftEntries", () => {
  it("starts unverified and without notes for a new country", () => {
    const entry = build([visaFree], null, []);
    expect(entry).toMatchObject({ status: "VISA_FREE", maxStayDays: 45, sourceA: "45" });
    expect(entry?.verifiedAt).toBeUndefined();
    expect(entry?.notesFa).toBeUndefined();
  });

  it("keeps everything that an unchanged source still supports", () => {
    expect(build([visaFree], null, [published])).toMatchObject({
      status: "VISA_FREE",
      maxStayDays: 45,
      notesFa: "یادداشت",
      notesEn: "Note",
      sourceUrl: "https://example.com",
      verifiedAt,
      verifiedBy: 7,
    });
  });

  it("keeps an admin's correction while the source repeats its mistake", () => {
    const corrected = { ...published, status: VisaStatus.VISA_REQUIRED, maxStayDays: null };
    expect(build([visaFree], null, [corrected])).toMatchObject({
      status: "VISA_REQUIRED",
      maxStayDays: null,
      sourceA: "45",
      verifiedAt,
    });
  });

  it("keeps an admin's correction when the source catches up with it", () => {
    const corrected = { ...published, status: VisaStatus.E_VISA, maxStayDays: null };
    expect(build([eVisa], null, [corrected])).toMatchObject({
      status: "E_VISA",
      sourceA: "e-visa",
      notesEn: "Note",
      verifiedAt,
    });
  });

  it("proposes a real source change, without old notes or verification", () => {
    const entry = build([eVisa], null, [published]);
    expect(entry).toMatchObject({
      status: "E_VISA",
      maxStayDays: null,
      sourceUrl: "https://example.com",
    });
    expect(entry?.notesFa).toBeUndefined();
    expect(entry?.notesEn).toBeUndefined();
    expect(entry?.verifiedAt).toBeUndefined();
  });

  it("flags a disagreement between the sources and asks for a new check", () => {
    expect(build([visaFree], [eVisa], [published])).toMatchObject({
      status: "VISA_FREE",
      sourceB: "e-visa",
      hasConflict: true,
      verifiedAt: null,
      verifiedBy: null,
    });
  });

  it("does not ask again about a disagreement that was already checked", () => {
    const resolved = { ...published, sourceB: "e-visa", hasConflict: true };
    expect(build([visaFree], [eVisa], [resolved])).toMatchObject({
      hasConflict: true,
      verifiedAt,
    });
    const required = source("visa required", VisaStatus.VISA_REQUIRED);
    expect(build([visaFree], [required], [resolved])).toMatchObject({ verifiedAt: null });
  });

  it("treats different stays as a disagreement, but not a missing stay or country", () => {
    const longer = source("90", VisaStatus.VISA_FREE, 90);
    const unlimited = source("visa free", VisaStatus.VISA_FREE);
    expect(build([visaFree], [longer], [])?.hasConflict).toBe(true);
    expect(build([visaFree], [unlimited], [])?.hasConflict).toBe(false);
    expect(build([visaFree], [], [])?.hasConflict).toBe(false);
  });

  it("keeps and flags a country that is missing from the source", () => {
    const entry = build([], null, [published]);
    expect(entry).toMatchObject({
      countryIso2: "GE",
      status: "VISA_FREE",
      sourceA: null,
      hasConflict: true,
      verifiedAt: null,
    });
    // After an admin has checked it, next month does not ask again.
    const checked = { ...published, sourceA: null, hasConflict: true };
    expect(build([], null, [checked])).toMatchObject({ hasConflict: true, verifiedAt });
  });
});
