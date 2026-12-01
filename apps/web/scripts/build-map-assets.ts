/**
 * Copies the self-hosted map and flags out of their npm packages. Also computes coordinates for
 * every country, and a separate list for those too small to have a shape in the 110m map. Run it after upgrading world-atlas or
 * country-flag-icons, and commit the result: pnpm --filter @iran-pass/web assets:build
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { feature } from "topojson-client";

import { type Coordinates, largestPolygonCentroid, type WorldTopology } from "../app/lib/world-map";

const require = createRequire(import.meta.url);
const webRoot = path.resolve(import.meta.dirname, "..");
const atlas = (file: string) => require.resolve(`world-atlas/${file}`);
const readTopology = (file: string) =>
  JSON.parse(readFileSync(atlas(file), "utf8")) as WorldTopology;

/** Leaves files that are already up to date alone, so file-sync tools see no changes. */
function writeIfChanged(file: string, content: string | Buffer) {
  const next = Buffer.from(content);
  if (existsSync(file) && readFileSync(file).equals(next)) return;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, next);
}

// Map
writeIfChanged(
  path.join(webRoot, "public/geo/countries-110m.json"),
  readFileSync(atlas("countries-110m.json")),
);

// Coordinates, keyed by ISO numeric code. Kosovo has none, so it uses its two-letter code.
const shown = new Set(
  readTopology("countries-110m.json").objects.countries.geometries.map(({ id }) => id),
);
const detailed = readTopology("countries-10m.json");
const coordinates: Record<string, Coordinates> = {};
const smallCountries: Record<string, Coordinates> = {};
for (const country of feature(detailed, detailed.objects.countries).features) {
  const id = country.id ?? (country.properties.name === "Kosovo" ? "XK" : undefined);
  // A few ids cover several features (e.g. Australia's 036): the first is the main one.
  if (id === undefined || id in coordinates) continue;
  const [longitude, latitude] = largestPolygonCentroid(country);
  const point: Coordinates = [Number(longitude.toFixed(2)), Number(latitude.toFixed(2))];
  coordinates[id] = point;
  if (country.id !== undefined && !shown.has(country.id)) smallCountries[id] = point;
}

function writeCoordinates(file: string, points: Record<string, Coordinates>) {
  const sorted = Object.entries(points).sort(([a], [b]) => a.localeCompare(b));
  // Built by hand, because JavaScript moves integer-like object keys such as "136" to the front.
  const lines = sorted.map(([id, [x, y]]) => `  "${id}": [${x}, ${y}]`);
  writeIfChanged(path.join(webRoot, "app/lib", file), `{\n${lines.join(",\n")}\n}\n`);
}
writeCoordinates("small-country-points.json", smallCountries);
writeCoordinates("country-coordinates.json", coordinates);

// Flags
const flagPackage = path.dirname(require.resolve("country-flag-icons/package.json"));
const flagSource = path.join(flagPackage, "3x2");
const flagTarget = path.join(webRoot, "public/flags");
const flags = readdirSync(flagSource).filter((file) => /^[A-Z]{2}\.svg$/.test(file));
for (const file of flags) {
  writeIfChanged(path.join(flagTarget, file), readFileSync(path.join(flagSource, file)));
}
writeIfChanged(path.join(flagTarget, "LICENSE"), readFileSync(path.join(flagPackage, "LICENSE")));
// Removes only flags that the package no longer has.
for (const file of readdirSync(flagTarget)) {
  if (/^[A-Z]{2}\.svg$/.test(file) && !flags.includes(file)) rmSync(path.join(flagTarget, file));
}
