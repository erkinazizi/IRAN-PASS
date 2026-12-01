/**
 * Copies the self-hosted map and flags out of their npm packages, and computes a point for every
 * country too small to have a shape in the 110m map. Run it after upgrading world-atlas or
 * country-flag-icons, and commit the result: pnpm --filter @iran-pass/web assets:build
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { feature } from "topojson-client";

import { largestPolygonCentroid, type WorldTopology } from "../app/lib/world-map";

const require = createRequire(import.meta.url);
const webRoot = path.resolve(import.meta.dirname, "..");
const atlas = (file: string) => require.resolve(`world-atlas/${file}`);
const readTopology = (file: string) =>
  JSON.parse(readFileSync(atlas(file), "utf8")) as WorldTopology;

// Map
mkdirSync(path.join(webRoot, "public/geo"), { recursive: true });
copyFileSync(atlas("countries-110m.json"), path.join(webRoot, "public/geo/countries-110m.json"));

// Points, keyed by ISO numeric code
const shown = new Set(
  readTopology("countries-110m.json").objects.countries.geometries.map(({ id }) => id),
);
const detailed = readTopology("countries-10m.json");
const points: Record<string, [number, number]> = {};
for (const country of feature(detailed, detailed.objects.countries).features) {
  if (country.id === undefined || shown.has(country.id)) continue;
  const id = String(country.id);
  // A few ids cover several features (e.g. Australia's 036): the first is the main one.
  if (id in points) continue;
  const [longitude, latitude] = largestPolygonCentroid(country);
  points[id] = [Number(longitude.toFixed(2)), Number(latitude.toFixed(2))];
}
const sorted = Object.entries(points).sort(([a], [b]) => a.localeCompare(b));
writeFileSync(
  path.join(webRoot, "app/lib/small-country-points.json"),
  // Strings, because JavaScript would move integer-like object keys such as "136" to the front.
  `{\n${sorted.map(([id, [x, y]]) => `  "${id}": [${x}, ${y}]`).join(",\n")}\n}\n`,
);

// Flags
const flagPackage = path.dirname(require.resolve("country-flag-icons/package.json"));
const flagSource = path.join(flagPackage, "3x2");
const flagTarget = path.join(webRoot, "public/flags");
rmSync(flagTarget, { recursive: true, force: true });
mkdirSync(flagTarget, { recursive: true });
for (const file of readdirSync(flagSource)) {
  if (/^[A-Z]{2}\.svg$/.test(file)) {
    copyFileSync(path.join(flagSource, file), path.join(flagTarget, file));
  }
}
copyFileSync(path.join(flagPackage, "LICENSE"), path.join(flagTarget, "LICENSE"));
