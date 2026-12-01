import { useTranslation } from "react-i18next";

import { formatNumber } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { matchesFilter, type StatusGroup } from "~/lib/categories";
import type { Place } from "~/lib/places";

import { PlaceFlag, PlaceStatus } from "./PlaceInfo";

interface CountryListProps {
  places: readonly Place[];
  filter: StatusGroup | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** The accessible equivalent of the maps: the same places, filter and panel. */
export function CountryList({ places, filter, selectedId, onSelect }: CountryListProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const visible = places.filter((place) => matchesFilter(place, filter));
  const total = { count: visible.length, formatted: formatNumber(locale, visible.length) };

  return (
    <>
      <p role="status" className="mb-3 text-sm text-slate-300">
        {t("list.count", total)}
      </p>
      <table className="w-full text-start text-sm">
        <caption className="sr-only">{t("list.caption")}</caption>
        <thead className="border-b border-slate-600 text-slate-300">
          <tr>
            <th scope="col" className="py-2 pe-3 text-start font-medium">
              {t("list.country")}
            </th>
            <th scope="col" className="py-2 pe-3 text-start font-medium">
              {t("list.status")}
            </th>
            <th scope="col" className="py-2 text-start font-medium">
              {t("panel.maxStay")}
            </th>
          </tr>
        </thead>
        <tbody>
          {visible.map((place) => (
            <tr
              key={place.id}
              className={`border-b border-slate-800 ${place.id === selectedId ? "bg-slate-800" : ""}`}
            >
              <th scope="row" className="pe-3 text-start font-normal">
                <button
                  type="button"
                  aria-current={place.id === selectedId ? "true" : undefined}
                  onClick={() => onSelect(place.id)}
                  className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-start underline decoration-slate-500 underline-offset-4 hover:decoration-slate-50"
                >
                  <PlaceFlag place={place} />
                  {place.name}
                </button>
              </th>
              <td className="pe-3">
                <PlaceStatus place={place} />
              </td>
              <td>
                {place.maxStayDays === null ? (
                  <span className="text-slate-400">{t("list.notSpecified")}</span>
                ) : (
                  t("panel.days", {
                    count: place.maxStayDays,
                    formatted: formatNumber(locale, place.maxStayDays),
                  })
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
