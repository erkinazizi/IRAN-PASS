import { type Locale, LOCALES } from "@iran-pass/shared";
import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";

import { serializeLocaleCookie } from "~/i18n/locale-cookie";
import { switchLocalePath } from "~/i18n/locale-path";
import { useLocale } from "~/i18n/use-locale";

const subscribeNever = () => () => {};

/** False on the server and during hydration, true afterwards. */
function useHydrated() {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

function rememberLocale(locale: Locale) {
  document.cookie = serializeLocaleCookie(locale, window.location.protocol === "https:");
}

export function LanguageSwitcher() {
  const { t } = useTranslation();
  const activeLocale = useLocale();
  const { pathname, search, hash } = useLocation();
  // Prerendered HTML knows neither the query string nor the hash, so add them after hydration.
  const suffix = useHydrated() ? search + hash : "";

  return (
    <nav aria-label={t("languageSwitcher.label")} className="flex gap-1">
      {LOCALES.map((locale) => (
        <Link
          key={locale}
          to={switchLocalePath(pathname, locale) + suffix}
          lang={locale}
          hrefLang={locale}
          aria-current={locale === activeLocale ? "true" : undefined}
          preventScrollReset
          onClick={() => rememberLocale(locale)}
          className="rounded-md px-3 py-1.5 text-sm hover:bg-slate-800 aria-[current]:bg-slate-800 aria-[current]:font-semibold"
        >
          {t(`languageSwitcher.${locale}`)}
        </Link>
      ))}
    </nav>
  );
}
