import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { isLocale, type Locale, LOCALES } from "@iran-pass/shared";

import { readSiteData } from "~/lib/site-data.server";
import { parseSiteUrl } from "~/lib/site-paths";

import { VideoDataError } from "../src/data";

export const root = fileURLToPath(new URL("..", import.meta.url));

export function parseLanguages(value: string | undefined): readonly Locale[] {
  if (value === undefined) return LOCALES;
  if (!isLocale(value)) throw new VideoDataError("--lang must be fa or en.");
  return [value];
}

/** Published data only: the API's export never has drafts. */
export async function loadData() {
  try {
    return {
      siteData: await readSiteData(),
      siteUrl: parseSiteUrl(process.env.VITE_SITE_URL || undefined),
    };
  } catch (error) {
    throw new VideoDataError(
      "Could not load the published visa data. Start the API, or set SITE_DATA_SOURCE " +
        `(see apps/video/.env.example). ${error instanceof Error ? error.message : ""}`,
    );
  }
}

/** For example out/1405-09-fa.mp4. Each language has its own calendar. */
export function getOutputPath(period: string, lang: Locale, extension: "mp4" | "gif"): string {
  mkdirSync(`${root}out`, { recursive: true });
  return `${root}out/${period}-${lang}.${extension}`;
}

/** Shows problems that can be fixed as one line, and anything else in full. */
export async function run(task: () => Promise<void>) {
  try {
    await task();
  } catch (error) {
    console.error(error instanceof VideoDataError ? error.message : error);
    process.exitCode = 1;
  }
}
