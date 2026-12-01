import { isLocale } from "@iran-pass/shared";
import { useTranslation } from "react-i18next";
import { data } from "react-router";

import { CategoryIcon } from "~/components/map/CategorySymbol";
import { PAGE_SLIDE } from "~/components/motion/PageTransition";
import { Breadcrumbs } from "~/components/ui/breadcrumbs";
import { CountryLinks } from "~/components/ui/country-links";
import { formatDate, formatSnapshotYear } from "~/i18n/format";
import { getI18n } from "~/i18n/i18n";
import { useLocale } from "~/i18n/use-locale";
import { STATUS_GROUPS } from "~/lib/categories";
import { getCountryGroups } from "~/lib/country-pages.server";
import { breadcrumbJsonLd, pageMeta } from "~/lib/seo";
import { getSiteData } from "~/lib/site-data.server";
import { countriesPath, homePath, shareImagePath } from "~/lib/site-paths";

import type { Route } from "./+types/countries";

export async function loader({ params }: Route.LoaderArgs) {
  if (!isLocale(params.lang)) throw data(null, { status: 404 });
  const siteData = await getSiteData();
  return {
    locale: params.lang,
    snapshot: siteData.snapshot,
    groups: getCountryGroups(siteData, params.lang, STATUS_GROUPS),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  // Missing when the loader failed and the error page is shown.
  if (!loaderData) return [];
  const { locale, snapshot } = loaderData;
  const { t } = getI18n(locale);
  return [
    ...pageMeta({
      locale,
      title: t("countries.metaTitle", { year: formatSnapshotYear(locale, snapshot) }),
      description: t("countries.metaDescription", {
        date: formatDate(locale, new Date(snapshot.publishedAt)),
      }),
      path: countriesPath,
      image: { path: shareImagePath(locale), alt: t("home.title") },
    }),
    breadcrumbJsonLd(locale, [
      { name: t("breadcrumbs.home"), path: homePath(locale) },
      { name: t("countries.title"), path: countriesPath(locale) },
    ]),
  ];
}

export default function Countries({ loaderData: { groups, snapshot } }: Route.ComponentProps) {
  const { t } = useTranslation();
  const locale = useLocale();

  return (
    <div {...PAGE_SLIDE} className="mx-auto max-w-5xl">
      <Breadcrumbs
        items={[
          { name: t("breadcrumbs.home"), path: homePath(locale) },
          { name: t("countries.title"), path: countriesPath(locale) },
        ]}
      />
      <h1 className="text-4xl leading-tight font-extrabold text-balance ltr:tracking-tight">
        {t("countries.title")}
      </h1>
      <p className="mt-4 text-muted">{t("countries.intro")}</p>
      <p className="mt-2 text-sm text-muted">
        {t("data.lastUpdated", { date: formatDate(locale, new Date(snapshot.publishedAt)) })}
      </p>
      {groups.map(({ group, countries }) => (
        <section key={group} className="mt-10">
          <h2 className="mb-3 flex items-center gap-3 text-xl font-bold">
            <CategoryIcon category={group} />
            {t(`categories.${group}`)}
          </h2>
          <CountryLinks countries={countries} />
        </section>
      ))}
    </div>
  );
}
