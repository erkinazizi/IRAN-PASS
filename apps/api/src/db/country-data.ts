import isoCountries from "i18n-iso-countries";
import en from "i18n-iso-countries/langs/en.json" with { type: "json" };
import fa from "i18n-iso-countries/langs/fa.json" with { type: "json" };

export interface CountrySeed {
  iso2: string;
  iso3: string;
  isoNumeric: string | null;
  nameFa: string;
  nameEn: string;
  slug: string;
}

/**
 * Corrections to i18n-iso-countries: common short names, names shared by two territories, and
 * neutral, matching Persian and English names for disputed territories (PLAN.md section 13).
 */
const OVERRIDES: Record<string, Partial<Omit<CountrySeed, "iso2">>> = {
  // Disputed territories. Western Sahara (EH) is already neutral in both languages.
  PS: { nameEn: "Palestine", nameFa: "فلسطین" },
  TW: { nameEn: "Taiwan" },
  // Kosovo has no ISO 3166-1 codes: XK/XKX are the usual user-assigned ones, and the number in
  // the package (983) is unofficial.
  XK: { iso3: "XKX", isoNumeric: null },

  // Names shared by two territories
  CD: { nameEn: "Democratic Republic of the Congo", nameFa: "جمهوری دموکراتیک کنگو" },
  CG: { nameEn: "Republic of the Congo", nameFa: "جمهوری کنگو" },
  MF: { nameEn: "Saint Martin", nameFa: "سن مارتن (فرانسه)" },
  SX: { nameEn: "Sint Maarten", nameFa: "سینت مارتن (هلند)" },

  // Short, current names
  AS: { nameFa: "ساموآی آمریکا" },
  BN: { nameEn: "Brunei" },
  BQ: { nameFa: "بونیر، سینت یوستاتیوس و سابا" },
  CF: { nameFa: "جمهوری آفریقای مرکزی" },
  CI: { nameEn: "Côte d'Ivoire" },
  CN: { nameEn: "China" },
  CZ: { nameEn: "Czechia" },
  FK: { nameFa: "جزایر فالکلند (مالویناس)" },
  FM: { nameEn: "Micronesia" },
  GM: { nameEn: "Gambia" },
  IR: { nameEn: "Iran" },
  LA: { nameEn: "Laos" },
  MD: { nameEn: "Moldova" },
  MK: { nameEn: "North Macedonia" },
  MM: { nameFa: "میانمار" },
  RE: { nameEn: "Réunion" },
  RU: { nameEn: "Russia" },
  SY: { nameEn: "Syria" },
  SZ: { nameFa: "اسواتینی" },
  TL: { nameFa: "تیمور شرقی" },
  // English searches still overwhelmingly use "Turkey".
  TR: { slug: "turkey" },
  TZ: { nameEn: "Tanzania" },
  US: { nameEn: "United States", nameFa: "ایالات متحدهٔ آمریکا" },
  VA: { nameEn: "Vatican City" },
  VG: { nameEn: "British Virgin Islands" },
  VI: { nameEn: "U.S. Virgin Islands" },
  ZA: { nameFa: "آفریقای جنوبی" },
};

export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\p{M}'.]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function required(value: string | string[] | undefined, what: string): string {
  const first = Array.isArray(value) ? value[0] : value;
  if (!first) throw new Error(`i18n-iso-countries has no ${what}`);
  return first;
}

function buildCountry(iso2: string): CountrySeed {
  const namesEn: Record<string, string | string[]> = en.countries;
  const namesFa: Record<string, string | string[]> = fa.countries;
  const country = {
    iso2,
    iso3: required(isoCountries.alpha2ToAlpha3(iso2), `alpha-3 code for ${iso2}`),
    isoNumeric: required(isoCountries.alpha2ToNumeric(iso2), `numeric code for ${iso2}`),
    nameEn: required(namesEn[iso2], `English name for ${iso2}`),
    nameFa: required(namesFa[iso2], `Persian name for ${iso2}`),
    ...OVERRIDES[iso2],
  };
  return { slug: slugify(country.nameEn), ...country };
}

/** Every ISO 3166-1 country and territory, plus Kosovo. */
export const COUNTRIES: readonly CountrySeed[] = Object.keys(isoCountries.getAlpha2Codes())
  .sort()
  .map(buildCountry);
