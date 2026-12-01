import type { VisaState } from "@iran-pass/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { PlaceFlag, PlaceStatus } from "~/components/map/PlaceInfo";
import { useLocale } from "~/i18n/use-locale";
import { formatDays } from "~/lib/country-content";
import { countryPath } from "~/lib/site-paths";

export interface ChangeItem {
  iso2: string;
  slug: string;
  name: string;
  before: VisaState | null;
  after: VisaState | null;
}

/** A card for each country, with its status before and after. */
export function ChangeList({ items }: { items: readonly ChangeItem[] }) {
  const { t } = useTranslation();
  const locale = useLocale();

  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <li key={item.iso2} className="rounded-xl border border-line/40 bg-surface p-4">
          <p className="flex items-center gap-3 font-bold">
            <PlaceFlag place={item} />
            {/* A removed country no longer has a page. */}
            {item.after ? (
              <Link to={countryPath(locale, item.slug)} className="underline underline-offset-4">
                {item.name}
              </Link>
            ) : (
              item.name
            )}
          </p>
          <dl className="mt-3 grid gap-2 text-sm">
            <State label={t("changes.from")} state={item.before} />
            <State label={t("changes.to")} state={item.after} />
          </dl>
        </li>
      ))}
    </ul>
  );
}

function State({ label, state }: { label: string; state: VisaState | null }) {
  const { t } = useTranslation();
  const locale = useLocale();

  return (
    <div className="flex gap-3">
      <dt className="w-14 shrink-0 text-muted">{label}</dt>
      <dd className="flex flex-wrap items-center gap-x-2">
        {state ? <PlaceStatus place={state} /> : t("changes.notListed")}
        {state && state.maxStayDays !== null && (
          <span>({formatDays(t, locale, state.maxStayDays)})</span>
        )}
      </dd>
    </div>
  );
}
