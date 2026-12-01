import { isLocale } from "@iran-pass/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { data, Link } from "react-router";

import { PlaceFlag, PlaceStatus } from "~/components/map/PlaceInfo";
import { PAGE_SLIDE } from "~/components/motion/PageTransition";
import { LazySponsors } from "~/components/sponsors/LazySponsors";
import { Breadcrumbs } from "~/components/ui/breadcrumbs";
import { CountryLinks } from "~/components/ui/country-links";
import { formatDate, formatSnapshotYear } from "~/i18n/format";
import { getI18n } from "~/i18n/i18n";
import { useLocale } from "~/i18n/use-locale";
import {
  COMMON_DOCUMENTS,
  describeCountry,
  describeVerification,
  formatDays,
  getFaq,
} from "~/lib/country-content";
import { getCountryPage } from "~/lib/country-pages.server";
import { breadcrumbJsonLd, faqJsonLd, pageMeta } from "~/lib/seo";
import { getSiteData } from "~/lib/site-data.server";
import { countriesPath, countryPath, homePath, shareImagePath } from "~/lib/site-paths";

import type { Route } from "./+types/country";

export async function loader({ params }: Route.LoaderArgs) {
  if (!isLocale(params.lang)) throw data(null, { status: 404 });
  const country = getCountryPage(await getSiteData(), params.lang, params.slug);
  if (!country) throw data(null, { status: 404 });
  return { locale: params.lang, country };
}

export function meta({ loaderData }: Route.MetaArgs) {
  // Missing when the loader failed and the error page is shown.
  if (!loaderData) return [];
  const { locale, country } = loaderData;
  const { name, slug, snapshot } = country;
  const { t } = getI18n(locale);
  return [
    ...pageMeta({
      locale,
      title: t("country.metaTitle", { name, year: formatSnapshotYear(locale, snapshot) }),
      description: describeCountry(t, locale, country),
      path: (target) => countryPath(target, slug),
      image: { path: shareImagePath(locale, slug), alt: t("country.title", { name }) },
    }),
    breadcrumbJsonLd(locale, [
      { name: t("breadcrumbs.home"), path: homePath(locale) },
      { name: t("countries.title"), path: countriesPath(locale) },
      { name, path: countryPath(locale, slug) },
    ]),
    faqJsonLd(locale, getFaq(t, locale, country)),
  ];
}

export default function Country({ loaderData: { country } }: Route.ComponentProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { iso2, slug, name, status, maxStayDays, notes, sourceUrl, verifiedAt } = country;
  const documents = COMMON_DOCUMENTS[status];

  return (
    <article {...PAGE_SLIDE} className="mx-auto max-w-3xl">
      <Breadcrumbs
        items={[
          { name: t("breadcrumbs.home"), path: homePath(locale) },
          { name: t("countries.title"), path: countriesPath(locale) },
          { name, path: countryPath(locale, slug) },
        ]}
      />
      <h1 className="text-3xl leading-tight font-extrabold text-balance ltr:tracking-tight sm:text-4xl sm:leading-tight">
        {t("country.title", { name })}
      </h1>

      <div className="mt-6 flex items-center gap-4 text-xl font-bold">
        <PlaceFlag place={country} />
        <PlaceStatus place={country} />
      </div>
      <p className="mt-4 text-lg">{t(`country.summary.${status}`, { name })}</p>
      <p
        className={
          verifiedAt ? "mt-4 text-muted" : "mt-4 rounded-lg border-s-4 border-accent bg-surface p-4"
        }
      >
        {describeVerification(t, locale, country)}
      </p>

      <dl className="mt-6 grid gap-5 sm:grid-cols-2 [&_dt]:mb-1 [&_dt]:text-sm [&_dt]:text-muted">
        {maxStayDays !== null && (
          <div>
            <dt>{t("panel.maxStay")}</dt>
            <dd>{formatDays(t, locale, maxStayDays)}</dd>
          </div>
        )}
        {sourceUrl && (
          <div>
            <dt>{t("panel.source")}</dt>
            <dd>
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4"
              >
                {t("panel.sourceLink")}
              </a>
            </dd>
          </div>
        )}
        {notes && (
          <div className="sm:col-span-2">
            <dt>{t("panel.notes")}</dt>
            <dd className="whitespace-pre-line">{notes}</dd>
          </div>
        )}
      </dl>
      <p className="mt-6 text-sm text-muted">
        {t("country.dataDate", {
          date: formatDate(locale, new Date(country.snapshot.publishedAt)),
        })}
      </p>
      <p className="mt-4">
        <Link to={`${homePath(locale)}?country=${iso2}`} className="underline underline-offset-4">
          {t("country.viewOnMap")}
        </Link>
      </p>

      <LazySponsors
        key={iso2}
        iso2={iso2}
        name={name}
        status={status}
        heading="h2"
        className="mt-12 border-y border-line/40 py-6"
      />

      {documents.length > 0 && (
        <Section title={t("country.documents.title")}>
          <p className="mb-3 text-muted">{t("country.documents.note")}</p>
          <ul className="list-disc space-y-1 ps-6">
            {documents.map((document) => (
              <li key={document}>{t(`country.documents.${document}`)}</li>
            ))}
          </ul>
        </Section>
      )}

      {/* A single entry is only the first data we published, not a change. */}
      {country.history.length > 1 && (
        <Section title={t("country.history.title")}>
          <table className="w-full text-sm">
            <caption className="mb-3 text-start text-muted">{t("country.history.caption")}</caption>
            <thead className="border-b border-line">
              <tr>
                {[t("country.history.date"), t("list.status"), t("panel.maxStay")].map((label) => (
                  <th key={label} scope="col" className="py-2 pe-3 text-start font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {country.history.toReversed().map((item) => (
                <tr key={item.publishedAt} className="border-b border-line/40">
                  <th scope="row" className="py-3 pe-3 text-start font-normal">
                    {formatDate(locale, new Date(item.publishedAt))}
                  </th>
                  <td className="pe-3">
                    <PlaceStatus place={item} />
                  </td>
                  <td>
                    {item.maxStayDays === null
                      ? t("list.notSpecified")
                      : formatDays(t, locale, item.maxStayDays)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <Section title={t("country.faq.title")}>
        <dl className="space-y-5">
          {getFaq(t, locale, country).map(({ question, answer }) => (
            <div key={question}>
              <dt className="font-bold">{question}</dt>
              <dd className="mt-1">{answer}</dd>
            </div>
          ))}
        </dl>
      </Section>

      {country.similar.length > 0 && (
        <Section title={t("country.similar")}>
          <CountryLinks countries={country.similar} />
        </Section>
      )}
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="mb-4 text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}
