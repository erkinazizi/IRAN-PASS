import {
  type Locale,
  type SnapshotInfo,
  type VisaExportCountry,
  type VisaExportResponse,
  type VisaHistoryItem,
  VisaStatus,
} from "@iran-pass/shared";
import { geoDistance } from "d3-geo";

import { categoryOf, type StatusGroup } from "./categories";
import coordinates from "./country-coordinates.json";

const SIMILAR_COUNT = 6;

export interface CountryLink {
  iso2: string;
  slug: string;
  name: string;
  status: VisaStatus;
}

/** Everything on a country's page, in one language only. */
export interface CountryPageData extends CountryLink {
  snapshot: SnapshotInfo;
  maxStayDays: number | null;
  notes: string | null;
  sourceUrl: string | null;
  verifiedAt: string | null;
  history: VisaHistoryItem[];
  /** The nearest countries in the same status group. */
  similar: CountryLink[];
}

function toLink(country: VisaExportCountry, locale: Locale): CountryLink {
  const { iso2, slug, status, nameFa, nameEn } = country;
  return { iso2, slug, status, name: locale === "fa" ? nameFa : nameEn };
}

/** Null only if the map data does not have the country. */
export function getCoordinates({
  iso2,
  isoNumeric,
}: Pick<VisaExportCountry, "iso2" | "isoNumeric">): [number, number] | null {
  const points: Record<string, number[] | undefined> = coordinates;
  const [longitude, latitude] = points[isoNumeric ?? iso2] ?? [];
  return longitude === undefined || latitude === undefined ? null : [longitude, latitude];
}

function findSimilar(
  countries: readonly VisaExportCountry[],
  country: VisaExportCountry,
): VisaExportCountry[] {
  const origin = getCoordinates(country);
  const group = categoryOf(country);
  // Having no data in common does not make countries similar.
  if (!origin || country.status === VisaStatus.UNKNOWN) return [];
  return countries
    .flatMap((other) => {
      const point = getCoordinates(other);
      if (!point || other.iso2 === country.iso2 || categoryOf(other) !== group) return [];
      return [{ other, distance: geoDistance(origin, point) }];
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, SIMILAR_COUNT)
    .map(({ other }) => other);
}

export function getCountryPage(
  { snapshot, countries }: VisaExportResponse,
  locale: Locale,
  slug: string,
): CountryPageData | null {
  const country = countries.find((candidate) => candidate.slug === slug);
  if (!country) return null;
  return {
    ...toLink(country, locale),
    snapshot,
    maxStayDays: country.maxStayDays,
    notes: locale === "fa" ? country.notesFa : country.notesEn,
    sourceUrl: country.sourceUrl,
    verifiedAt: country.verifiedAt,
    history: country.history,
    similar: findSimilar(countries, country).map((other) => toLink(other, locale)),
  };
}

export interface CountryGroup {
  group: StatusGroup;
  countries: CountryLink[];
}

/** Every country that has a page, by status group and then by name. */
export function getCountryGroups(
  { countries }: VisaExportResponse,
  locale: Locale,
  groups: readonly StatusGroup[],
): CountryGroup[] {
  const collator = new Intl.Collator(locale);
  const links = countries
    .map((country) => toLink(country, locale))
    .sort((a, b) => collator.compare(a.name, b.name));
  return groups
    .map((group) => ({
      group,
      countries: links.filter((country) => categoryOf(country) === group),
    }))
    .filter((entry) => entry.countries.length > 0);
}
