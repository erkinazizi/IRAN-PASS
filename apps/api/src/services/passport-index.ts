import { HOME_COUNTRY_ISO2, iso2Schema, type VisaStatus } from "@iran-pass/shared";
import { z } from "zod";

import { normalizeRequirement } from "./normalize-requirement";

/**
 * As of December 2026 this file has not changed since February 2026, so an import without
 * changes does not prove that visa rules are unchanged (PLAN.md section 4.2).
 */
export const PASSPORT_INDEX_CSV_URL =
  "https://raw.githubusercontent.com/imorte/passport-index-data/main/passport-index-tidy-iso2.csv";

const HEADER = "Passport,Destination,Requirement";
const DOWNLOAD_TIMEOUT_MS = 30_000;
/** The file is about 0.6 MB. */
const MAX_DOWNLOAD_BYTES = 5 * 1024 * 1024;
/** The dataset covers 199 countries; fewer rows than this means a truncated or wrong file. */
const MIN_DESTINATIONS = 190;

const rowSchema = z.tuple([
  iso2Schema,
  iso2Schema,
  // Stored as-is in visa_entries.source_a, so allow only short, plain text.
  z.string().regex(/^[A-Za-z0-9 -]{1,40}$/, "Unexpected Requirement value"),
]);

export interface SourceEntry {
  countryIso2: string;
  status: VisaStatus;
  maxStayDays: number | null;
  /** The Requirement value exactly as downloaded. */
  raw: string;
}

/** Downloads the tidy ISO-2 CSV. The content is untrusted until `parsePassportIndexCsv`. */
export async function downloadPassportIndexCsv(
  url: string = PASSPORT_INDEX_CSV_URL,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const response = await fetchFn(url, {
    redirect: "error",
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok || !response.body) {
    throw new Error(`Download failed with HTTP ${response.status}: ${url}`);
  }

  // Count while streaming: Content-Length can be missing or wrong.
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_DOWNLOAD_BYTES) {
      throw new Error(`Download is larger than ${MAX_DOWNLOAD_BYTES} bytes: ${url}`);
    }
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * Validates every row of the file and returns the Iranian passport's destinations, without
 * Iran itself. Throws on any malformed input instead of importing part of it.
 */
export function parsePassportIndexCsv(csv: string): SourceEntry[] {
  const [header, ...lines] = csv.trimEnd().split(/\r?\n/);
  if (header !== HEADER) throw new Error(`Unexpected CSV header, expected "${HEADER}"`);

  const entries = new Map<string, SourceEntry>();
  let ownCountryRows = 0;

  for (const [index, line] of lines.entries()) {
    const lineNumber = index + 2;
    const row = rowSchema.safeParse(line.split(","));
    if (!row.success) {
      throw new Error(`Invalid CSV row at line ${lineNumber}:\n${z.prettifyError(row.error)}`);
    }
    const [passport, destination, raw] = row.data;
    if (passport !== HOME_COUNTRY_ISO2) continue;

    const normalized = normalizeRequirement(raw);
    const isOwnCountry = normalized.kind === "own-country";
    if (isOwnCountry !== (destination === HOME_COUNTRY_ISO2)) {
      throw new Error(`Line ${lineNumber}: "${raw}" is not valid for destination ${destination}`);
    }
    if (isOwnCountry) {
      ownCountryRows++;
      continue;
    }
    if (entries.has(destination)) {
      throw new Error(`Line ${lineNumber}: duplicate destination ${destination}`);
    }
    entries.set(destination, {
      countryIso2: destination,
      status: normalized.status,
      maxStayDays: normalized.maxStayDays,
      raw,
    });
  }

  if (ownCountryRows !== 1) {
    throw new Error(`Expected one ${HOME_COUNTRY_ISO2} own-country row, found ${ownCountryRows}`);
  }
  if (entries.size < MIN_DESTINATIONS) {
    throw new Error(`Expected at least ${MIN_DESTINATIONS} destinations, found ${entries.size}`);
  }
  return [...entries.values()];
}
