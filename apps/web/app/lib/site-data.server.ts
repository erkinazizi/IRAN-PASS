import { readFile } from "node:fs/promises";

import { type VisaExportResponse, visaExportResponseSchema } from "@iran-pass/shared";

const CACHE_MS = 60_000;

/** An http(s) URL or a file. Builds use a file, so that every page has the same data. */
function getSource(): string {
  const api = process.env.VITE_API_URL || "http://127.0.0.1:3001";
  return process.env.SITE_DATA_SOURCE || `${api.replace(/\/$/, "")}/api/visa/export`;
}

export async function readSiteData(source = getSource()): Promise<VisaExportResponse> {
  let content: unknown;
  if (/^https?:\/\//.test(source)) {
    const response = await fetch(source, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`${source} answered with status ${response.status}`);
    content = await response.json();
  } else {
    content = JSON.parse(await readFile(source, "utf8"));
  }
  return visaExportResponseSchema.parse(content);
}

let cached: { data: Promise<VisaExportResponse>; expires: number } | undefined;

/** Failures are not cached, so the next request tries again. */
export function getSiteData(): Promise<VisaExportResponse> {
  if (!cached || cached.expires < Date.now()) {
    const data = readSiteData();
    const entry = { data, expires: Date.now() + CACHE_MS };
    cached = entry;
    data.catch(() => {
      if (cached === entry) cached = undefined;
    });
  }
  return cached.data;
}
