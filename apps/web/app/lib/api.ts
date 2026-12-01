import type { Locale } from "@iran-pass/shared";

/** Empty in production unless configured: the API is then expected on the site's own origin. */
const API_URL = (
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://127.0.0.1:3001" : "")
).replace(/\/$/, "");

export function currentVisasUrl(locale: Locale): string {
  return `${API_URL}/api/visa/current?lang=${locale}`;
}

export function visaCountryUrl(iso2: string, locale: Locale): string {
  return `${API_URL}/api/visa/${iso2}?lang=${locale}`;
}
