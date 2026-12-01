import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { VisaStatus } from "@iran-pass/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { categoryOf } from "~/lib/categories";
import { CATEGORY_VISUALS } from "~/lib/category-visuals";
import { buildPlaces } from "~/lib/places";
import { buildMapLayout, findPlaceAt, locatePlace, reportUnmatchedShapes } from "~/lib/world-map";

import { visaCountries } from "./fixtures/api";
import { topology, topologyFile } from "./fixtures/topology";

const places = buildPlaces("en", visaCountries("en"));
const layout = buildMapLayout(topology, places);
const placeOf = (shape: string) => layout.shapes.find(({ key }) => key === shape)?.place;

afterEach(() => vi.restoreAllMocks());

it("serves the unmodified map from world-atlas", () => {
  const original = createRequire(import.meta.url).resolve("world-atlas/countries-110m.json");
  expect(readFileSync(topologyFile, "utf8")).toBe(readFileSync(original, "utf8"));
});

it("has a self-hosted flag for every place with a code", () => {
  const missing = places
    .flatMap(({ iso2 }) => iso2 ?? [])
    .filter((iso2) => !existsSync(new URL(`../public/flags/${iso2}.svg`, import.meta.url)));
  expect(missing).toEqual([]);
});

describe("matching shapes to places", () => {
  it("matches every shape of the real map, each to its own place, and gives it a color", () => {
    expect(layout.shapes).toHaveLength(177);
    expect(new Set(layout.shapes.map(({ key }) => key)).size).toBe(177);
    expect(layout.shapes.filter(({ place }) => !place)).toEqual([]);
    expect(new Set(layout.shapes.map(({ place }) => place)).size).toBe(177);
    for (const { place } of layout.shapes) {
      expect(CATEGORY_VISUALS[categoryOf(place)].color).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("matches by zero-padded ISO number", () => {
    expect(placeOf("Georgia")?.id).toBe("GE");
    expect(placeOf("Afghanistan")).toMatchObject({ id: "AF", isoNumeric: "004" });
  });

  it("matches Kosovo, which has no ISO number, by name", () => {
    expect(placeOf("Kosovo")).toMatchObject({ id: "XK", isoNumeric: null });
  });

  it("shows areas without a code as no data, separate from their neighbors", () => {
    expect(placeOf("N. Cyprus")).toMatchObject({
      id: "northern-cyprus",
      iso2: null,
      status: VisaStatus.UNKNOWN,
    });
    expect(placeOf("Somaliland")).toMatchObject({
      id: "somaliland",
      iso2: null,
      status: VisaStatus.UNKNOWN,
    });
    expect(placeOf("Cyprus")?.id).toBe("CY");
    expect(placeOf("Somalia")?.id).toBe("SO");
  });

  it.each([
    ["Greenland", "GL"],
    ["W. Sahara", "EH"],
    ["Antarctica", "AQ"],
    ["Falkland Is.", "FK"],
    ["Fr. S. Antarctic Lands", "TF"],
    ["New Caledonia", "NC"],
    ["Puerto Rico", "PR"],
  ])("shows %s, which the API leaves out, as no data", (shape, id) => {
    expect(placeOf(shape)).toMatchObject({ id, status: VisaStatus.UNKNOWN });
  });

  it("shows Iran as the home country, without a visa status", () => {
    const iran = placeOf("Iran");
    expect(iran).toMatchObject({ id: "IR", iso2: null, status: null });
    expect(categoryOf(iran ?? null)).toBe("home");
  });

  it("uses the API's entry for a territory once there is one", () => {
    const [country] = visaCountries("en");
    if (!country) throw new Error("No fixture");
    const greenland = {
      ...country,
      iso2: "GL",
      isoNumeric: "304",
      status: VisaStatus.VISA_REQUIRED,
    };
    const updated = buildPlaces("en", [greenland]);
    expect(updated.filter(({ id }) => id === "GL")).toHaveLength(1);
    const shape = buildMapLayout(topology, updated).shapes.find(({ key }) => key === "Greenland");
    expect(shape?.place?.status).toBe(VisaStatus.VISA_REQUIRED);
  });

  it("still colors a shape that matches nothing, and reports it once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const incomplete = buildMapLayout(
      topology,
      places.filter(({ id }) => id !== "FR"),
    );
    const france = incomplete.shapes.find(({ key }) => key === "France");
    expect(france?.place).toBeNull();
    expect(categoryOf(null)).toBe("unknown");

    reportUnmatchedShapes(layout);
    expect(warn).not.toHaveBeenCalled();
    reportUnmatchedShapes(incomplete);
    reportUnmatchedShapes(incomplete);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.join(" ")).toContain("France (250)");
  });
});

describe("positions", () => {
  it("can locate every place, including countries too small to have a shape", () => {
    expect(places.filter(({ id }) => !locatePlace(layout, id))).toEqual([]);
    expect(layout.markers.map(({ place }) => place.id)).toEqual(
      expect.arrayContaining(["SG", "MT", "MV", "VA", "TV"]),
    );
    expect(locatePlace(layout, "nowhere")).toBeNull();
  });

  it("locates a country by its main part", () => {
    // Not pulled toward French Guiana
    const [longitude, latitude] = locatePlace(layout, "FR") ?? [0, 0];
    expect(longitude).toBeCloseTo(2.5, 0);
    expect(latitude).toBeCloseTo(46.5, 0);
  });

  it("finds what is drawn at a position, with markers above shapes", () => {
    expect(findPlaceAt(layout, [44.8, 41.7], 1)?.id).toBe("GE");
    expect(findPlaceAt(layout, [12.45, 41.9], 1)?.id).toBe("VA");
    expect(findPlaceAt(layout, [9, 45.5], 1)?.id).toBe("IT");
    expect(findPlaceAt(layout, [-30, 0], 1)).toBeNull();
  });
});
