/**
 * Saves the published visa data for one build, so that every page, share image and sitemap entry
 * comes from the same snapshot. Fails if there is no data, because a build without it would remove
 * every country page from the site.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { readSiteData } from "../app/lib/site-data.server";

const target = process.argv[2];
if (!target) throw new Error("Usage: fetch-site-data.ts <output file>");

try {
  const siteData = await readSiteData();
  if (siteData.countries.length === 0) throw new Error("The published snapshot has no countries");
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(siteData));
  console.log(
    `Saved ${siteData.countries.length} countries (snapshot ${siteData.snapshot.periodGregorian}).`,
  );
} catch (error) {
  console.error(
    "Could not load the visa data for this build. Start the API with published data, or set " +
      "SITE_DATA_SOURCE (see apps/web/.env.example).\n",
    error,
  );
  process.exit(1);
}
