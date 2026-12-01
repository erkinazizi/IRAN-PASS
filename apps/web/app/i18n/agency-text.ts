import { LOCALES } from "@iran-pass/shared";
import { useTranslation } from "react-i18next";

import agencyEn from "~/locales/agency.en.json";
import agencyFa from "~/locales/agency.fa.json";

import { getI18n } from "./i18n";

// Most visitors never see these pages, so only they load this text. It never changes, so adding it
// to the shared instances is safe.
const AGENCY = { fa: agencyFa, en: agencyEn };
for (const locale of LOCALES) getI18n(locale).addResourceBundle(locale, "agency", AGENCY[locale]);

/**
 * Text about buying slots, for the agency and admin pages. Always use this instead of
 * `useTranslation("agency")`: importing this file is what adds the text.
 */
export function useAgencyText() {
  return useTranslation("agency");
}
