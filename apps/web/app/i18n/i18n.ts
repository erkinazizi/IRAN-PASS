import type { Locale } from "@iran-pass/shared";
import { createInstance, type i18n } from "i18next";

import en from "~/locales/en.json";
import fa from "~/locales/fa.json";

function createI18n(locale: Locale, translation: typeof fa): i18n {
  const instance = createInstance();
  void instance.init({
    lng: locale,
    // Never fall back to the other language.
    fallbackLng: false,
    resources: { [locale]: { translation } },
    initAsync: false,
    // React already escapes rendered values.
    interpolation: { escapeValue: false },
  });
  return instance;
}

// One immutable instance per language. Changing the language of a shared instance would leak
// between requests that the server renders concurrently.
const instances: Record<Locale, i18n> = {
  fa: createI18n("fa", fa),
  en: createI18n("en", en),
};

export function getI18n(locale: Locale): i18n {
  return instances[locale];
}
