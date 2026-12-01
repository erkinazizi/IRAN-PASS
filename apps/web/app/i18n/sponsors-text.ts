import { LOCALES } from "@iran-pass/shared";
import { useTranslation } from "react-i18next";

import sponsorsEn from "~/locales/sponsors.en.json";
import sponsorsFa from "~/locales/sponsors.fa.json";

import { getI18n } from "./i18n";

// Loaded with the sponsors, which most countries do not have. See agency-text.ts.
const SPONSORS = { fa: sponsorsFa, en: sponsorsEn };
for (const locale of LOCALES) {
  getI18n(locale).addResourceBundle(locale, "sponsors", SPONSORS[locale]);
}

/** Use this instead of `useTranslation("sponsors")`: importing this file adds the text. */
export function useSponsorsText() {
  return useTranslation("sponsors");
}
