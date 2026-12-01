import { COUNTRIES } from "../src/db/country-data";

export const HEADER = "Passport,Destination,Requirement";

/** 198 real destinations, like the real file. */
const DESTINATIONS = COUNTRIES.map(({ iso2 }) => iso2)
  .filter((iso2) => iso2 !== "IR")
  .slice(0, 198);

/** A valid CSV: every destination is "visa required" unless overridden. */
export function buildCsv(overrides: Record<string, string> = {}): string {
  const rows = DESTINATIONS.map((iso2) => `IR,${iso2},${overrides[iso2] ?? "visa required"}`);
  return [HEADER, "AF,AL,e-visa", "IR,IR,-1", ...rows, ""].join("\n");
}
