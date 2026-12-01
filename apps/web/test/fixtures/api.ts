import {
  type ChangesListResponse,
  type ChangesResponse,
  type Locale,
  type VisaCountry,
  type VisaCountryResponse,
  type VisaCurrentResponse,
  VisaStatus,
} from "@iran-pass/shared";

import destinations from "./destinations.json";

const STATUSES = Object.values(VisaStatus);

/**
 * The 198 destinations the API lists, with their real codes and names. Statuses are made up:
 * they only cycle through every value.
 */
export function visaCountries(locale: Locale): VisaCountry[] {
  return destinations.map(({ nameEn, nameFa, ...codes }, index) => ({
    ...codes,
    name: locale === "fa" ? nameFa : nameEn,
    status: STATUSES[index % STATUSES.length] ?? VisaStatus.UNKNOWN,
    maxStayDays: codes.iso2 === "GE" ? 45 : null,
    notes: codes.iso2 === "GE" ? (locale === "fa" ? "یادداشت آزمایشی" : "Test note") : null,
  }));
}

export const snapshot = {
  periodJalali: "1405-09",
  periodGregorian: "2026-12",
  publishedAt: "2026-12-01T08:00:00.000Z",
};

export function currentResponse(lang: Locale): VisaCurrentResponse {
  return { lang, snapshot, countries: visaCountries(lang) };
}

export function countryResponse(iso2: string, lang: Locale): VisaCountryResponse | null {
  const country = visaCountries(lang).find((candidate) => candidate.iso2 === iso2);
  if (!country) return null;
  const isGeorgia = iso2 === "GE";
  return {
    lang,
    snapshot,
    country: {
      ...country,
      sourceUrl: isGeorgia ? "https://example.com/georgia" : null,
      verifiedAt: isGeorgia ? "2026-11-30T08:00:00.000Z" : null,
      sponsors: [],
    },
  };
}

const changesInfo = (lang: Locale) => ({
  slug: lang === "fa" ? "1405-09" : "2026-12",
  publishedAt: snapshot.publishedAt,
  changeCount: 1,
});

export function changesList(lang: Locale): ChangesListResponse {
  return { lang, changes: [changesInfo(lang)] };
}

export function changesPage(lang: Locale): ChangesResponse {
  return {
    ...changesInfo(lang),
    lang,
    summary: null,
    items: [
      {
        iso2: "GE",
        slug: "georgia",
        name: lang === "fa" ? "گرجستان" : "Georgia",
        before: { status: VisaStatus.E_VISA, maxStayDays: null },
        after: { status: VisaStatus.VISA_FREE, maxStayDays: 45 },
      },
    ],
  };
}
