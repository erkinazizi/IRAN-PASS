import { useTranslation } from "react-i18next";

import { VisaExplorer } from "~/components/map/VisaExplorer";
import { getI18n } from "~/i18n/i18n";
import { localeFromPathname } from "~/i18n/locale-path";

import { pageMeta } from "~/lib/seo";
import { homePath, shareImagePath } from "~/lib/site-paths";

import type { Route } from "./+types/home";

export function meta({ location }: Route.MetaArgs) {
  const locale = localeFromPathname(location.pathname);
  const { t } = getI18n(locale);
  return pageMeta({
    locale,
    title: t("home.metaTitle"),
    description: t("home.metaDescription"),
    path: homePath,
    image: { path: shareImagePath(locale), alt: t("home.title") },
  });
}

export default function Home() {
  const { t } = useTranslation();

  return (
    <VisaExplorer>
      <h1 className="text-4xl leading-tight font-extrabold text-balance ltr:tracking-tight sm:text-5xl sm:leading-tight xl:text-[2.5rem]">
        {t("home.title")}
      </h1>
      <p className="mt-4 max-w-2xl text-muted sm:text-lg">{t("home.intro")}</p>
    </VisaExplorer>
  );
}
