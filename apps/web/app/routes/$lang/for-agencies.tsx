import { Link, useNavigate } from "react-router";

import { RegisterForm } from "~/components/agency/AccountForms";
import { PriceTable } from "~/components/agency/PriceTable";
import { PAGE_SLIDE } from "~/components/motion/PageTransition";
import { Breadcrumbs } from "~/components/ui/breadcrumbs";
import { useAgencyText } from "~/i18n/agency-text";
import { getI18n } from "~/i18n/i18n";
import { localeFromPathname } from "~/i18n/locale-path";
import { useLocale } from "~/i18n/use-locale";
import { breadcrumbJsonLd, pageMeta } from "~/lib/seo";
import { agencyPath, forAgenciesPath, homePath, shareImagePath } from "~/lib/site-paths";

import type { Route } from "./+types/for-agencies";

const BENEFITS = ["where", "languages", "report", "trust"] as const;
const STEPS = ["1", "2", "3", "4"] as const;

export function meta({ location }: Route.MetaArgs) {
  const locale = localeFromPathname(location.pathname);
  const { t } = getI18n(locale);
  return [
    ...pageMeta({
      locale,
      title: t("agency:landing.metaTitle"),
      description: t("agency:landing.metaDescription"),
      path: forAgenciesPath,
      image: { path: shareImagePath(locale), alt: t("home.title") },
    }),
    breadcrumbJsonLd(locale, [
      { name: t("breadcrumbs.home"), path: homePath(locale) },
      { name: t("forAgencies.title"), path: forAgenciesPath(locale) },
    ]),
  ];
}

export default function ForAgencies() {
  const { t } = useAgencyText();
  const { t: tSite } = getI18n(useLocale());
  const locale = useLocale();
  const navigate = useNavigate();

  return (
    <div {...PAGE_SLIDE} className="mx-auto max-w-5xl">
      <Breadcrumbs
        items={[
          { name: tSite("breadcrumbs.home"), path: homePath(locale) },
          { name: tSite("forAgencies.title"), path: forAgenciesPath(locale) },
        ]}
      />
      <h1 className="text-4xl leading-tight font-extrabold text-balance ltr:tracking-tight">
        {t("landing.title")}
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-muted">{t("landing.intro")}</p>
      <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <a
          href="#register"
          className="flex min-h-11 items-center rounded-lg bg-accent px-5 font-bold text-canvas"
        >
          {t("account.register")}
        </a>
        <Link to={agencyPath(locale)} className="underline underline-offset-4">
          {t("account.hasAccount")}
        </Link>
      </p>

      <ul className="mt-12 grid gap-4 sm:grid-cols-2">
        {BENEFITS.map((benefit) => (
          <li key={benefit} className="rounded-2xl border border-line/60 bg-surface p-5">
            <h2 className="text-lg font-bold">{t(`landing.benefits.${benefit}.title`)}</h2>
            <p className="mt-2 text-muted">{t(`landing.benefits.${benefit}.text`)}</p>
          </li>
        ))}
      </ul>

      <section className="mt-12">
        <h2 className="mb-4 text-2xl font-bold">{t("landing.howTitle")}</h2>
        {/* The browser numbers the steps, but only Persian needs its own digits. */}
        <ol className="list-decimal space-y-2 ps-6 rtl:[list-style-type:persian]">
          {STEPS.map((step) => (
            <li key={step}>{t(`landing.how.${step}`)}</li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <h2 className="mb-4 text-2xl font-bold">{t("landing.pricesTitle")}</h2>
        <p className="mb-4 text-muted">{t("landing.pricesIntro")}</p>
        <PriceTable />
      </section>

      <section id="register" className="mt-12 scroll-mt-6">
        <h2 className="mb-4 text-2xl font-bold">{t("account.registerTitle")}</h2>
        <RegisterForm onRegister={() => void navigate(agencyPath(locale, "profile"))} />
      </section>
    </div>
  );
}
