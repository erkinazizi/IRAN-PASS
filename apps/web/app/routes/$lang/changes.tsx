import { isLocale } from "@iran-pass/shared";
import { useTranslation } from "react-i18next";
import { data, Link } from "react-router";

import { PAGE_SLIDE } from "~/components/motion/PageTransition";
import { Breadcrumbs } from "~/components/ui/breadcrumbs";
import { formatDate, formatNumber, formatPeriod } from "~/i18n/format";
import { getI18n } from "~/i18n/i18n";
import { useLocale } from "~/i18n/use-locale";
import { listChanges } from "~/lib/changes-pages.server";
import { breadcrumbJsonLd, pageMeta } from "~/lib/seo";
import { getSiteData } from "~/lib/site-data.server";
import { changesListPath, changesPath, homePath, shareImagePath } from "~/lib/site-paths";

import type { Route } from "./+types/changes";

export async function loader({ params }: Route.LoaderArgs) {
  if (!isLocale(params.lang)) throw data(null, { status: 404 });
  return { locale: params.lang, changes: listChanges(await getSiteData(), params.lang) };
}

export function meta({ loaderData }: Route.MetaArgs) {
  // Missing when the loader failed and the error page is shown.
  if (!loaderData) return [];
  const { locale } = loaderData;
  const { t } = getI18n(locale);
  return [
    ...pageMeta({
      locale,
      title: t("changes.metaTitle"),
      description: t("changes.metaDescription"),
      path: changesListPath,
      image: { path: shareImagePath(locale), alt: t("home.title") },
    }),
    breadcrumbJsonLd(locale, [
      { name: t("breadcrumbs.home"), path: homePath(locale) },
      { name: t("changes.title"), path: changesListPath(locale) },
    ]),
  ];
}

export default function Changes({ loaderData: { changes } }: Route.ComponentProps) {
  const { t } = useTranslation();
  const locale = useLocale();

  return (
    <div {...PAGE_SLIDE} className="mx-auto max-w-3xl">
      <Breadcrumbs
        items={[
          { name: t("breadcrumbs.home"), path: homePath(locale) },
          { name: t("changes.title"), path: changesListPath(locale) },
        ]}
      />
      <h1 className="text-4xl leading-tight font-extrabold text-balance ltr:tracking-tight">
        {t("changes.title")}
      </h1>
      <p className="mt-4 text-muted">{t("changes.intro")}</p>
      {changes.length === 0 ? (
        <p className="mt-8">{t("changes.empty")}</p>
      ) : (
        <ul className="mt-8">
          {changes.map(({ slug, publishedAt, changeCount }) => (
            <li key={slug} className="border-b border-line/40 py-4">
              <Link
                to={changesPath(locale, slug)}
                className="text-lg font-bold underline underline-offset-4"
              >
                {formatPeriod(locale, slug)}
              </Link>
              <p className="mt-1 text-sm text-muted">
                {t("changes.count", {
                  count: changeCount,
                  formatted: formatNumber(locale, changeCount),
                })}
                . {t("changes.published", { date: formatDate(locale, new Date(publishedAt)) })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
