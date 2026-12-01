import { describe, expect, it } from "vitest";

import { normalizeRequirement } from "../src/services/normalize-requirement";

describe("normalizeRequirement", () => {
  it.each([
    ["visa free", "VISA_FREE"],
    ["visa on arrival", "VISA_ON_ARRIVAL"],
    ["e-visa", "E_VISA"],
    ["eta", "ETA"],
    ["visa required", "VISA_REQUIRED"],
    ["no admission", "NO_ADMISSION"],
    ["  Visa Required ", "VISA_REQUIRED"],
  ])("maps %j to %s", (raw, status) => {
    expect(normalizeRequirement(raw)).toEqual({ kind: "entry", status, maxStayDays: null });
  });

  it.each([
    ["1", 1],
    ["14", 14],
    ["90", 90],
    ["360", 360],
  ])("treats %j as visa-free days", (raw, maxStayDays) => {
    expect(normalizeRequirement(raw)).toEqual({ kind: "entry", status: "VISA_FREE", maxStayDays });
  });

  it("recognizes the passport's own country", () => {
    expect(normalizeRequirement("-1")).toEqual({ kind: "own-country" });
  });

  it.each(["", "0", "-2", "1.5", "9999", "covid ban", "Hayya Entry Permit", "constructor"])(
    "never guesses for %j",
    (raw) => {
      expect(normalizeRequirement(raw)).toEqual({
        kind: "entry",
        status: "UNKNOWN",
        maxStayDays: null,
      });
    },
  );
});
