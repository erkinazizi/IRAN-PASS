import { useTranslation } from "react-i18next";

import { type Category, STATUS_GROUPS } from "~/lib/categories";

import { CategoryIcon, CategorySwatch } from "./CategorySymbol";

const CATEGORIES: readonly Category[] = [...STATUS_GROUPS, "home"];

/**
 * Below the map, or over its corner when `floating` and there is room. Only the globe leaves its
 * corners empty: on the flat map a floating legend would cover countries.
 */
export function Legend({ floating }: { floating: boolean }) {
  const { t } = useTranslation();

  return (
    <section
      aria-label={t("legend.title")}
      className={`mt-2 rounded-xl bg-slate-900/90 p-3 text-xs ${floating ? "@4xl:absolute @4xl:start-0 @4xl:bottom-10" : ""}`}
    >
      <ul
        className={`grid grid-cols-2 gap-x-4 gap-y-2 @xl:grid-cols-3 ${floating ? "@4xl:grid-cols-1" : "@4xl:grid-cols-4"}`}
      >
        {CATEGORIES.map((category) => (
          <li key={category} className="flex items-center gap-2">
            <CategorySwatch category={category} />
            <CategoryIcon category={category} />
            {t(`categories.${category}`)}
          </li>
        ))}
      </ul>
    </section>
  );
}
