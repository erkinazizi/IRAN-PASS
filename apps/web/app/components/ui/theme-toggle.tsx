import { useTranslation } from "react-i18next";

import { setTheme, useTheme } from "~/lib/theme";

const SUN =
  "M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M13 3l-1 1M4 12l-1 1";
const MOON = "M13.5 9.5A6 6 0 0 1 6.5 2.5a6 6 0 1 0 7 7z";

export function ThemeToggle() {
  const { t } = useTranslation();
  const next = useTheme() === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      aria-label={t(`theme.${next}`)}
      onClick={() => setTheme(next)}
      className="flex size-11 cursor-pointer items-center justify-center rounded-full hover:bg-raised"
    >
      <svg aria-hidden viewBox="0 0 16 16" width={18} height={18}>
        <path
          d={next === "light" ? SUN : MOON}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
