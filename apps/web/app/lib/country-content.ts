import { type Locale, VisaStatus } from "@iran-pass/shared";
import type { TFunction } from "i18next";

import { formatDate, formatNumber } from "~/i18n/format";

import type { CountryPageData } from "./country-pages.server";

const ENTRY_DOCUMENTS = ["passport", "ticket", "accommodation", "funds"] as const;
const ONLINE_DOCUMENTS = ["passport", "photo", "ticket", "accommodation", "funds"] as const;
const EMBASSY_DOCUMENTS = [
  "passport",
  "photo",
  "form",
  "ticket",
  "accommodation",
  "funds",
  "insurance",
  "ties",
] as const;

type DocumentName = (typeof EMBASSY_DOCUMENTS)[number];

/** General examples. There is no data about the documents that each country asks for. */
export const COMMON_DOCUMENTS: Record<VisaStatus, readonly DocumentName[]> = {
  [VisaStatus.VISA_FREE]: ENTRY_DOCUMENTS,
  [VisaStatus.VISA_ON_ARRIVAL]: ENTRY_DOCUMENTS,
  [VisaStatus.E_VISA]: ONLINE_DOCUMENTS,
  [VisaStatus.ETA]: ONLINE_DOCUMENTS,
  [VisaStatus.VISA_REQUIRED]: EMBASSY_DOCUMENTS,
  [VisaStatus.NO_ADMISSION]: [],
  [VisaStatus.UNKNOWN]: [],
};

export function formatDays(t: TFunction, locale: Locale, days: number): string {
  return t("panel.days", { count: days, formatted: formatNumber(locale, days) });
}

/** Says whether someone checked the data against an official source. */
export function describeVerification(
  t: TFunction,
  locale: Locale,
  { verifiedAt }: Pick<CountryPageData, "verifiedAt">,
): string {
  if (!verifiedAt) return t("country.unverified");
  return t("country.verified", { date: formatDate(locale, new Date(verifiedAt)) });
}

/**
 * Search results show this without the rest of the page, so a missing verification comes right
 * after the status, where it is least likely to be cut off.
 */
export function describeCountry(t: TFunction, locale: Locale, country: CountryPageData): string {
  const { name, status, maxStayDays, snapshot, verifiedAt } = country;
  return [
    t(`country.summary.${status}`, { name }),
    !verifiedAt && t("country.unverifiedShort"),
    maxStayDays !== null &&
      t("country.maxStaySentence", { days: formatDays(t, locale, maxStayDays) }),
    t("country.dataDate", { date: formatDate(locale, new Date(snapshot.publishedAt)) }),
  ]
    .filter(Boolean)
    .join(" ");
}

export interface FaqItem {
  question: string;
  answer: string;
}

/**
 * Used for both the visible FAQ and its structured data, which must match. Search engines can show
 * one answer by itself, so the visa answer says whether the data was verified.
 */
export function getFaq(t: TFunction, locale: Locale, country: CountryPageData): FaqItem[] {
  const { name, status, maxStayDays } = country;
  const verification = describeVerification(t, locale, country);
  const items: FaqItem[] = [
    {
      question: t("country.faq.visaQuestion", { name }),
      answer: `${t(`country.summary.${status}`, { name })} ${verification}`,
    },
  ];
  if (maxStayDays !== null) {
    const days = formatDays(t, locale, maxStayDays);
    items.push({
      question: t("country.faq.stayQuestion", { name }),
      answer: `${t("country.faq.stayAnswer", { days })} ${verification}`,
    });
  }
  items.push({
    question: t("country.faq.checkQuestion", { name }),
    answer: t("country.faq.checkAnswer"),
  });
  return items;
}
