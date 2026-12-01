import { useTranslation } from "react-i18next";

export const VIEWS = ["globe", "map", "list"] as const;
export type View = (typeof VIEWS)[number];

export function isView(value: unknown): value is View {
  return (VIEWS as readonly unknown[]).includes(value);
}

interface ViewSwitchProps {
  /** Null until hydration, when the default view for this device is known. */
  value: View | null;
  onChange: (view: View) => void;
}

export function ViewSwitch({ value, onChange }: ViewSwitchProps) {
  const { t } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t("view.label")}
      className="flex rounded-full border border-slate-600 p-1"
    >
      {VIEWS.map((view) => (
        <button
          key={view}
          type="button"
          aria-pressed={value === view}
          onClick={() => onChange(view)}
          className="min-h-9 flex-1 cursor-pointer rounded-full px-4 text-sm whitespace-nowrap hover:bg-slate-800 aria-pressed:bg-slate-50 aria-pressed:text-slate-950"
        >
          {t(`view.${view}`)}
        </button>
      ))}
    </div>
  );
}
