import type { Agency } from "@iran-pass/shared";
import { NavLink, Outlet } from "react-router";

import { BUTTON, Notice } from "~/components/admin/ui";
import { LoginForm } from "~/components/agency/AccountForms";
import { AgencyQuery } from "~/components/agency/ui";
import { PAGE_SLIDE } from "~/components/motion/PageTransition";
import { useAgencyText } from "~/i18n/agency-text";
import { getI18n } from "~/i18n/i18n";
import { localeFromPathname } from "~/i18n/locale-path";
import { useLocale } from "~/i18n/use-locale";
import { type AgencyContext, agencyRequest, useAgencyData } from "~/lib/agency-api";
import { ApiError } from "~/lib/private-api";
import { agencyPath } from "~/lib/site-paths";

import type { Route } from "./+types/layout";

const PAGES = [
  ["overview", undefined],
  ["profile", "profile"],
  ["buy", "buy"],
  ["payments", "payments"],
] as const;

export function meta({ location }: Route.MetaArgs) {
  const { t } = getI18n(localeFromPathname(location.pathname));
  return [{ title: t("agency:metaTitle") }, { name: "robots", content: "noindex, nofollow" }];
}

/** Everything inside loads in the browser and needs a session, so the HTML has no private data. */
export default function AgencyLayout() {
  const { t } = useAgencyText();
  const locale = useLocale();
  const { result, reload } = useAgencyData<Agency>("/me");
  const isLoggedOut =
    result.status === "error" && result.error instanceof ApiError && result.error.status === 401;

  async function logOut() {
    try {
      await agencyRequest("POST", "/logout");
    } catch {
      // The session may have already ended. Reloading shows what is true now.
    }
    await reload();
  }

  return (
    <div {...PAGE_SLIDE} className="mx-auto max-w-5xl">
      {isLoggedOut ? (
        <LoginForm onLogin={reload} />
      ) : (
        <AgencyQuery result={result} reload={reload}>
          {(agency) => (
            <>
              <div className="mb-6 flex flex-wrap items-center gap-3">
                <p className="me-auto min-w-0 text-lg font-bold break-words">
                  {locale === "fa" ? agency.nameFa : agency.nameEn}{" "}
                  <span className="rounded-full border border-line px-3 py-1 text-xs font-normal whitespace-nowrap">
                    {t(`agencyStatus.${agency.status}`)}
                  </span>
                </p>
                <button type="button" onClick={() => void logOut()} className={BUTTON}>
                  {t("account.logout")}
                </button>
              </div>
              <nav
                aria-label={t("nav.label")}
                className="mb-8 flex gap-1 overflow-x-auto border-b border-line/40"
              >
                {PAGES.map(([name, page]) => (
                  <NavLink
                    key={name}
                    to={agencyPath(locale, page)}
                    end
                    className="flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm whitespace-nowrap aria-[current]:border-accent aria-[current]:font-bold"
                  >
                    {t(`nav.${name}`)}
                  </NavLink>
                ))}
              </nav>
              {agency.status !== "VERIFIED" && (
                <div className="mb-8">
                  <Notice>{t(`notice.${agency.status}`)}</Notice>
                </div>
              )}
              <Outlet context={{ agency, reload } satisfies AgencyContext} />
            </>
          )}
        </AgencyQuery>
      )}
    </div>
  );
}
