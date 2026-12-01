import type { VisaStatus } from "@iran-pass/shared";
import { describe, expect, it } from "vitest";

import { diffEntries } from "../src/services/diff";

const entry = (countryIso2: string, status: VisaStatus, maxStayDays: number | null = null) => ({
  countryIso2,
  status,
  maxStayDays,
});

describe("diffEntries", () => {
  it("finds nothing when only the order differs", () => {
    const a = entry("GE", "VISA_FREE", 45);
    const b = entry("TR", "VISA_FREE", 90);
    expect(diffEntries([a, b], [b, a])).toEqual([]);
    expect(diffEntries([], [])).toEqual([]);
  });

  it("reports changes to the status or the allowed stay", () => {
    const changes = diffEntries(
      [entry("TR", "VISA_FREE", 90), entry("AM", "VISA_FREE", 90), entry("DE", "VISA_REQUIRED")],
      [entry("TR", "VISA_FREE", 30), entry("AM", "E_VISA"), entry("DE", "VISA_REQUIRED")],
    );
    expect(changes).toEqual([
      {
        type: "changed",
        countryIso2: "AM",
        before: { status: "VISA_FREE", maxStayDays: 90 },
        after: { status: "E_VISA", maxStayDays: null },
      },
      {
        type: "changed",
        countryIso2: "TR",
        before: { status: "VISA_FREE", maxStayDays: 90 },
        after: { status: "VISA_FREE", maxStayDays: 30 },
      },
    ]);
  });

  it("reports added and removed countries, sorted by code", () => {
    expect(diffEntries([entry("ZW", "E_VISA")], [entry("AL", "E_VISA")])).toEqual([
      {
        type: "added",
        countryIso2: "AL",
        before: null,
        after: { status: "E_VISA", maxStayDays: null },
      },
      {
        type: "removed",
        countryIso2: "ZW",
        before: { status: "E_VISA", maxStayDays: null },
        after: null,
      },
    ]);
  });

  it("ignores fields other than the status and stay", () => {
    const previous = { ...entry("GE", "VISA_FREE", 45), notesFa: "یادداشت" };
    expect(diffEntries([previous], [entry("GE", "VISA_FREE", 45)])).toEqual([]);
  });
});
