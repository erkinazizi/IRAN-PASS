import { useTranslation } from "react-i18next";

import { formatNumber } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { STATUS_GROUPS, type StatusGroup } from "~/lib/categories";

import { CategoryIcon } from "./CategorySymbol";

const CHIP =
  "flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-slate-600 px-4 text-sm hover:bg-slate-800 aria-pressed:border-slate-50 aria-pressed:bg-slate-50 aria-pressed:text-slate-950";

interface StatusFilterProps {
  counts: Record<StatusGroup, number>;
  value: StatusGroup | null;
  onChange: (value: StatusGroup | null) => void;
}

export function StatusFilter({ counts, value, onChange }: StatusFilterProps) {
  const { t } = useTranslation();
  const locale = useLocale();

  return (
    <div
      role="group"
      aria-label={t("filter.label")}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:flex-wrap"
    >
      <button
        type="button"
        aria-pressed={value === null}
        onClick={() => onChange(null)}
        className={CHIP}
      >
        {t("filter.all")}
      </button>
      {STATUS_GROUPS.map((group) => (
        <button
          key={group}
          type="button"
          aria-pressed={value === group}
          onClick={() => onChange(value === group ? null : group)}
          className={CHIP}
        >
          <CategoryIcon category={group} />
          {t(`categories.${group}`)} <span>({formatNumber(locale, counts[group])})</span>
        </button>
      ))}
    </div>
  );
}
