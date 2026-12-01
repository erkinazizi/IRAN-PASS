import type { Locale } from "@iran-pass/shared";
import { useLocation } from "react-router";

import { localeFromPathname } from "./locale-path";

/** The URL is the single source of truth for the active language. */
export function useLocale(): Locale {
  return localeFromPathname(useLocation().pathname);
}
