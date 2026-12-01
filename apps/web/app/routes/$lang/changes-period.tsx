import { isLocale } from "@iran-pass/shared";
import { useTranslation } from "react-i18next";
import { data, redirect } from "react-router";

import { PAGE_SLIDE } from "~/components/motion/PageTransition";
import { Breadcrumbs } from "~/components/ui/breadcrumbs";
import { ChangeList } from "~/components/ui/change-list";
import { formatDate, formatNumber, formatPeriod } from "~/i18n/format";
import { getI18n } from "~/i18n/i18n";
import { useLocale } from "~/i18n/use-locale";
import { getChangesPage } from "~/lib/changes-pages.server";
import { breadcrumbJsonLd, pageMeta } from "~/lib/seo";
import { getSiteData } from "~/lib/site-data.server";
import { changesListPath, changesPath, homePath, shareImagePath } from "~/lib/site-paths";

import type { Route } from "./+types/changes-period";

export async function loader({ params }: Route.LoaderArgs) {
  if (!isLocale(params.lang)) throw data(null, { status: 404 });
  const page = getChangesPage(await getSiteData(), params.lang, params.period);
  if (!page) throw data(null, { status: 404 });
  // The other calendar's period finds the page too, but each language has only one address for it.
  if (page.slug !== params.period) throw redirect(page.paths[params.lang], 301);
  return { locale: params.lang, page, paths: page.paths };
}

export function meta({ loaderData }: Route.MetaArgs) {
  // Missing when the loader failed and the error page is shown.
  if (!loaderData) return [];
  const { locale, page, paths } = loaderData;
  const { t } = getI18n(locale);
  const period = formatPeriod(locale, page.slug);
  return [
    ...pageMeta({
      locale,
      title: t("changes.pageMetaTitle", { period }),
      description: t("changes.pageMetaDescription", {
        changes: t("changes.count", {
          count: page.items.length,
          formatted: formatNumber(locale, page.items.length),
        }),
        date: formatDate(locale, new Date(page.publishedAt)),
      }),
      path: (target) => paths[target],
      image: { path: shareImagePath(locale), alt: t("home.title") },
    }),
    breadcrumbJsonLd(locale, [
      { name: t("breadcrumbs.home"), path: homePath(locale) },
      { name: t("changes.title"), path: changesListPath(locale) },
      { name: period, path: paths[locale] },
    ]),
  ];
}

export default function ChangesPeriod({ loaderData: { page } }: Route.ComponentProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const period = formatPeriod(locale, page.slug);

  return (
    <article {...PAGE_SLIDE} className="mx-auto max-w-5xl">
      <Breadcrumbs
        items={[
          { name: t("breadcrumbs.home"), path: homePath(locale) },
          { name: t("changes.title"), path: changesListPath(locale) },
          { name: period, path: changesPath(locale, page.slug) },
        ]}
      />
      <h1 className="text-3xl leading-tight font-extrabold text-balance ltr:tracking-tight sm:text-4xl sm:leading-tight">
        {t("changes.pageTitle", { period })}
      </h1>
      <p className="mt-3 text-sm text-muted">
        {t("changes.published", { date: formatDate(locale, new Date(page.publishedAt)) })}
      </p>
      {page.summary && <p className="mt-6 max-w-3xl text-lg whitespace-pre-line">{page.summary}</p>}
      <div className="mt-8">
        {page.items.length > 0 ? <ChangeList items={page.items} /> : <p>{t("changes.none")}</p>}
      </div>
    </article>
  );
}
