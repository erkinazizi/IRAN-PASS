import { type Locale, LOCALES, type VisaState } from "@iran-pass/shared";

import { formatNumber } from "~/i18n/format";
import { getI18n } from "~/i18n/i18n";

import en from "./locales/video.en.json";
import fa from "./locales/video.fa.json";

// The video uses the website's own text, so that the two always say the same. It only adds its own.
const VIDEO = { fa, en };
for (const locale of LOCALES) getI18n(locale).addResourceBundle(locale, "video", VIDEO[locale]);

export function getText(locale: Locale) {
  return getI18n(locale).getFixedT(locale);
}

export function getVideoText(locale: Locale) {
  return getI18n(locale).getFixedT(locale, "video");
}

/** "45 days", or null if the maximum stay is not known. */
export function describeStay(locale: Locale, state: VisaState | null): string | null {
  if (state?.maxStayDays == null) return null;
  return getText(locale)("panel.days", {
    count: state.maxStayDays,
    formatted: formatNumber(locale, state.maxStayDays),
  });
}

/** The exact status. A country that was added or removed has no status on one side. */
export function describeStatus(locale: Locale, state: VisaState | null): string {
  const t = getText(locale);
  return state ? t(`status.${state.status}`) : t("changes.notListed");
}
