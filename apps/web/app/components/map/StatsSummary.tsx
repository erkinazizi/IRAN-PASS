import { LOCALE_DIRECTION } from "@iran-pass/shared";
import * as m from "motion/react-m";
import { useId } from "react";
import { useTranslation } from "react-i18next";

import { Counter } from "~/components/motion/Counter";
import { useLocale } from "~/i18n/use-locale";
import { STATUS_GROUPS, type StatusGroup } from "~/lib/categories";

import { CategoryIcon, CategoryPattern } from "./CategorySymbol";

const COUNTED = ["visa-free", "on-arrival", "online", "required"] as const;

/** The main counts, and a bar that shows every group's share with the map's own patterns. */
export function StatsSummary({ counts }: { counts: Record<StatusGroup, number> }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const id = useId();

  return (
    <section aria-label={t("stats.label")}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
        {COUNTED.map((group) => (
          <div key={group} className="flex flex-col-reverse justify-end">
            <dt className="flex items-center gap-2 text-sm text-muted">
              <CategoryIcon category={group} />
              {t(`categories.${group}`)}
            </dt>
            <dd className="mb-1 text-4xl leading-tight font-bold">
              <Counter value={counts[group]} />
            </dd>
          </div>
        ))}
      </dl>
      <m.div
        aria-hidden
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
        style={{ originX: LOCALE_DIRECTION[locale] === "rtl" ? 1 : 0 }}
        className="mt-5 flex h-4 gap-0.5 overflow-hidden rounded-sm"
      >
        {STATUS_GROUPS.filter((group) => counts[group] > 0).map((group) => (
          <svg key={group} className="h-full min-w-1 basis-0" style={{ flexGrow: counts[group] }}>
            <defs>
              <CategoryPattern id={`${id}-${group}`} category={group} />
            </defs>
            <rect width="100%" height="100%" fill={`url(#${id}-${group})`} />
          </svg>
        ))}
      </m.div>
    </section>
  );
}
