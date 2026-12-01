import { type Locale, LOCALES } from "@iran-pass/shared";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";

import { serializeLocaleCookie } from "~/i18n/locale-cookie";
import { switchLocalePath } from "~/i18n/locale-path";
import { useLocale } from "~/i18n/use-locale";
import { useHydrated } from "~/lib/use-hydrated";

function rememberLocale(locale: Locale) {
  document.cookie = serializeLocaleCookie(locale, window.location.protocol === "https:");
}

interface LanguageSwitcherProps {
  /** For pages whose address is not the same in both languages. */
  paths?: Record<Locale, string> | undefined;
}

export function LanguageSwitcher({ paths }: LanguageSwitcherProps) {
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
          to={(paths?.[locale] ?? switchLocalePath(pathname, locale)) + suffix}
          lang={locale}
          hrefLang={locale}
          aria-current={locale === activeLocale ? "true" : undefined}
          preventScrollReset
          onClick={() => rememberLocale(locale)}
          className="rounded-md px-3 py-1.5 text-sm hover:bg-raised aria-[current]:bg-raised aria-[current]:font-semibold"
        >
          {t(`languageSwitcher.${locale}`)}
        </Link>
      ))}
    </nav>
  );
}
