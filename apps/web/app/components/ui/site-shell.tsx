import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { useLocale } from "~/i18n/use-locale";

import { LanguageSwitcher } from "./language-switcher";

export function SiteShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const locale = useLocale();

  return (
    <div className="mx-auto flex min-h-dvh max-w-7xl flex-col px-4">
      <header className="flex items-center justify-between py-4">
        <Link to={`/${locale}`} className="font-bold">
          {t("site.name")}
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="grow py-8 sm:py-12">{children}</main>
      <footer className="border-t border-slate-800 py-6 text-sm text-slate-300">
        {t("site.disclaimer")}
      </footer>
    </div>
  );
}
