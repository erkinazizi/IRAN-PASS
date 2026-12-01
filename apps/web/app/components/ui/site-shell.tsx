import type { Locale } from "@iran-pass/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { useLocale } from "~/i18n/use-locale";

import { changesListPath, countriesPath, forAgenciesPath } from "~/lib/site-paths";
import { PageTransition } from "~/components/motion/PageTransition";

import { LanguageSwitcher } from "./language-switcher";
import { ThemeToggle } from "./theme-toggle";

interface SiteShellProps {
  /** See LanguageSwitcher. */
  paths?: Record<Locale, string> | undefined;
  children: ReactNode;
}

export function SiteShell({ paths, children }: SiteShellProps) {
  const { t } = useTranslation();
  const locale = useLocale();

  return (
    <div className="mx-auto flex min-h-dvh max-w-[90rem] flex-col overflow-x-clip px-4 sm:px-6">
      <header className="flex items-center justify-between py-4">
        <Link to={`/${locale}`} className="flex items-center gap-2 font-bold">
          <KhatamStar />
          {t("site.name")}
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LanguageSwitcher paths={paths} />
        </div>
      </header>
      <main className="grow py-6 sm:py-8">
        <PageTransition>{children}</PageTransition>
      </main>
      <footer className="border-t border-line/40 py-6 text-sm text-muted">
        <p>{t("site.disclaimer")}</p>
        <p className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          <Link to={countriesPath(locale)} className="underline underline-offset-4">
            {t("countries.title")}
          </Link>
          <Link to={changesListPath(locale)} className="underline underline-offset-4">
            {t("changes.title")}
          </Link>
          <Link to={forAgenciesPath(locale)} className="underline underline-offset-4">
            {t("forAgencies.title")}
          </Link>
        </p>
      </footer>
    </div>
  );
}

/** The same eight-pointed star as in the night sky behind the page. */
function KhatamStar() {
  return (
    <svg aria-hidden viewBox="-8 -8 16 16" width={18} height={18} className="text-accent">
      <path
        d="M0-8 2.3-5.7H5.7V-2.3L8 0 5.7 2.3V5.7H2.3L0 8-2.3 5.7H-5.7V2.3L-8 0-5.7-2.3V-5.7H-2.3Z"
        fill="currentColor"
      />
    </svg>
  );
}
