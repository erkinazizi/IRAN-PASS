/** Adds the sitemap, robots.txt and share images to a build, then checks every page. */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { LOCALES } from "@iran-pass/shared";

import { readSiteData } from "../app/lib/site-data.server";
import { parseSiteUrl, shareImagePath } from "../app/lib/site-paths";
import { checkBuild } from "./check-pages";
import { buildRobots, buildSitemap } from "./seo-files";
import { drawCountryImage, drawSiteImage } from "./share-image";

const client = path.resolve(import.meta.dirname, "../build/client");
const siteUrl = parseSiteUrl(process.env.VITE_SITE_URL);
const siteData = await readSiteData();

function write(pathname: string, content: string | Buffer) {
  const file = path.join(client, pathname);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

write("sitemap.xml", buildSitemap(siteData, siteUrl));
write("robots.txt", buildRobots(siteUrl));
for (const locale of LOCALES) {
  write(shareImagePath(locale), await drawSiteImage(locale));
  for (const country of siteData.countries) {
    write(shareImagePath(locale, country.slug), await drawCountryImage(locale, country));
  }
}

// The server also needs the data, to answer 404 for addresses that were not prerendered. This is
// next to the public files, not among them. React Router empties build/, so it is copied last.
writeFileSync(path.join(client, "../site-data.json"), JSON.stringify(siteData));

const { pages, problems } = checkBuild(client, siteData, siteUrl);
if (problems.length > 0) {
  console.error(
    `${problems.length} problems in the prerendered pages:\n${problems.slice(0, 30).join("\n")}`,
  );
  process.exit(1);
}
console.log(`Checked ${pages} prerendered pages, including their language links and share images.`);
if (!siteUrl) {
  console.warn("VITE_SITE_URL is not set, so robots.txt keeps search engines out of this build.");
}
