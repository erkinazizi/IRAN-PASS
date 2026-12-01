import { geoArea, geoCentroid, geoContains, geoDistance } from "d3-geo";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";

import type { Place } from "./places";
import smallCountryPoints from "./small-country-points.json";

/** World-atlas ids are zero-padded ISO numeric codes. Some disputed areas have no id. */
export type CountryFeature = Feature<Polygon | MultiPolygon, { name: string }>;
export type WorldTopology = Topology<{ countries: GeometryCollection<{ name: string }> }>;
export type Coordinates = [longitude: number, latitude: number];

export const WORLD_TOPOLOGY_URL = "/geo/countries-110m.json";

/** World-atlas names of the shapes that have no id. */
const PLACE_ID_BY_FEATURE_NAME: Record<string, string> = {
  Kosovo: "XK",
  "N. Cyprus": "northern-cyprus",
  Somaliland: "somaliland",
};

export interface MapShape {
  key: string;
  feature: CountryFeature;
  /** Null if no place matches. It is then drawn as "no data" and cannot be selected. */
  place: Place | null;
}

/** A country too small to have a shape. */
export interface MapMarker {
  place: Place;
  coordinates: Coordinates;
}

export interface MapLayout {
  shapes: MapShape[];
  markers: MapMarker[];
}

const featureCache = new WeakMap<WorldTopology, CountryFeature[]>();

function toFeatures(topology: WorldTopology): CountryFeature[] {
  let features = featureCache.get(topology);
  if (!features) {
    const collection = feature(topology, topology.objects.countries);
    features = (collection as FeatureCollection<Polygon | MultiPolygon, { name: string }>).features;
    featureCache.set(topology, features);
  }
  return features;
}

/** Matches map shapes to places, and places without a shape to a point. */
export function buildMapLayout(topology: WorldTopology, places: readonly Place[]): MapLayout {
  const byId = new Map(places.map((place) => [place.id, place]));
  const byNumeric = new Map(
    places.flatMap((place) => (place.isoNumeric ? [[place.isoNumeric, place] as const] : [])),
  );

  const shapes = toFeatures(topology).map((shape): MapShape => {
    const { name } = shape.properties;
    const place =
      shape.id === undefined
        ? byId.get(PLACE_ID_BY_FEATURE_NAME[name] ?? "")
        : byNumeric.get(String(shape.id));
    return { key: name, feature: shape, place: place ?? null };
  });

  const drawn = new Set(shapes.map(({ place }) => place));
  const points: Record<string, number[] | undefined> = smallCountryPoints;
  const markers = places.flatMap((place): MapMarker[] => {
    const [longitude, latitude] = (place.isoNumeric && points[place.isoNumeric]) || [];
    if (drawn.has(place) || longitude === undefined || latitude === undefined) return [];
    return [{ place, coordinates: [longitude, latitude] }];
  });

  return { shapes, markers };
}

const reported = new Set<string>();

/** Development only: names shapes that match no place, so missing mappings get noticed. */
export function reportUnmatchedShapes({ shapes }: MapLayout) {
  const unmatched = shapes
    .filter(({ key, place }) => !place && !reported.has(key))
    .map(({ key, feature: { id } }) => {
      reported.add(key);
      return `${key} (${id ?? "no id"})`;
    });
  if (unmatched.length) console.warn("Map shapes without a matching place:", unmatched.join(", "));
}

/** The center of the main part, so France is not pulled toward French Guiana. */
export function largestPolygonCentroid({ geometry }: Feature): Coordinates {
  if (geometry.type === "Polygon") return geoCentroid(geometry);
  if (geometry.type !== "MultiPolygon") throw new Error(`Unexpected geometry: ${geometry.type}`);
  const [largest] = geometry.coordinates
    .map((coordinates): Polygon => ({ type: "Polygon", coordinates }))
    .map((polygon) => ({ polygon, area: geoArea(polygon) }))
    .sort((a, b) => b.area - a.area);
  if (!largest) throw new Error("Empty geometry");
  return geoCentroid(largest.polygon);
}

/** Where to move the map to show a place, or null if it is not on the map. */
export function locatePlace({ shapes, markers }: MapLayout, id: string): Coordinates | null {
  const shape = shapes.find(({ place }) => place?.id === id);
  if (shape) return largestPolygonCentroid(shape.feature);
  return markers.find(({ place }) => place.id === id)?.coordinates ?? null;
}

/** The place drawn at a position. Markers win, because some of them sit on top of a shape. */
export function findPlaceAt(
  { shapes, markers }: MapLayout,
  position: Coordinates,
  markerRadius: number,
): Place | null {
  const nearest = markers
    .map((marker) => ({ marker, distance: geoDistance(marker.coordinates, position) }))
    .sort((a, b) => a.distance - b.distance)[0];
  if (nearest && nearest.distance <= (markerRadius * Math.PI) / 180) return nearest.marker.place;
  return shapes.find(({ feature: shape }) => geoContains(shape, position))?.place ?? null;
}
