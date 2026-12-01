import {
  HOME_COUNTRY_ISO2,
  type Locale,
  LOCALES,
  type VisaCountry,
  VisaStatus,
} from "@iran-pass/shared";

import { getI18n } from "~/i18n/i18n";

import { normalizeForSearch } from "./search";

/**
 * Territories that have a shape on the map but may have no entry in the published snapshot.
 * An entry from the API always wins over this list.
 */
const MAP_TERRITORIES = [
  { id: "AQ", isoNumeric: "010" },
  { id: "EH", isoNumeric: "732" },
  { id: "FK", isoNumeric: "238" },
  { id: "GL", isoNumeric: "304" },
  { id: "NC", isoNumeric: "540" },
  { id: "PR", isoNumeric: "630" },
  { id: "TF", isoNumeric: "260" },
] as const;

/** Map shapes with no ISO code. They are never merged into another country's status. */
const AREAS_WITHOUT_CODE = ["northern-cyprus", "somaliland"] as const;

const HOME_ISO_NUMERIC = "364";

export interface Place {
  /** ISO alpha-2 code, or a name for the areas that have no code. Used in the URL. */
  id: string;
  /**
   * Code for the flag and the details request. Null where neither applies: areas without a code,
   * and the home country, which is not a destination.
   */
  iso2: string | null;
  isoNumeric: string | null;
  /** Null if the place has no page of its own. */
  slug: string | null;
  /** In the page's language. */
  name: string;
  /** Null only for the home country, which has no visa status. */
  status: VisaStatus | null;
  maxStayDays: number | null;
  notes: string | null;
  /** Normalized names in both languages, plus codes. For matching only: never display these. */
  searchKeys: string[];
}

function searchKeys(...names: (string | null | undefined)[]): string[] {
  return names.filter((name) => name != null).map(normalizeForSearch);
}

/**
 * Everything the map, list and search can show, sorted by name.
 *
 * The API returns names in one language per request, so `otherLanguage` is the same list in the
 * other language. It may be missing (still loading, or failed): search then matches one language.
 */
export function buildPlaces(
  locale: Locale,
  countries: readonly VisaCountry[],
  otherLanguage: readonly VisaCountry[] = [],
): Place[] {
  const { t } = getI18n(locale);
  const otherNames = new Map(otherLanguage.map(({ iso2, name }) => [iso2, name]));
  const listed = new Set(countries.map(({ iso2 }) => iso2));
  const noPage = { slug: null };
  const noData = { ...noPage, status: VisaStatus.UNKNOWN, maxStayDays: null, notes: null };

  const places: Place[] = [
    ...countries
      .filter(({ iso2 }) => iso2 !== HOME_COUNTRY_ISO2)
      .map((country) => ({
        id: country.iso2,
        iso2: country.iso2,
        isoNumeric: country.isoNumeric,
        slug: country.slug,
        name: country.name,
        status: country.status,
        maxStayDays: country.maxStayDays,
        notes: country.notes,
        searchKeys: searchKeys(
          country.name,
          otherNames.get(country.iso2),
          country.iso2,
          country.iso3,
        ),
      })),
    ...MAP_TERRITORIES.filter(({ id }) => !listed.has(id)).map(({ id, isoNumeric }) => ({
      ...noData,
      id,
      iso2: id,
      isoNumeric,
      name: t(`territories.${id}`),
      searchKeys: searchKeys(...LOCALES.map((lang) => getI18n(lang).t(`territories.${id}`)), id),
    })),
    ...AREAS_WITHOUT_CODE.map((id) => ({
      ...noData,
      id,
      iso2: null,
      isoNumeric: null,
      name: t(`territories.${id}`),
      searchKeys: searchKeys(...LOCALES.map((lang) => getI18n(lang).t(`territories.${id}`))),
    })),
    {
      ...noPage,
      id: HOME_COUNTRY_ISO2,
      iso2: null,
      isoNumeric: HOME_ISO_NUMERIC,
      name: t("home.country"),
      status: null,
      maxStayDays: null,
      notes: null,
      searchKeys: searchKeys(
        ...LOCALES.map((lang) => getI18n(lang).t("home.country")),
        "IR",
        "IRN",
      ),
    },
  ];

  const collator = new Intl.Collator(locale);
  return places.sort((a, b) => collator.compare(a.name, b.name));
}
