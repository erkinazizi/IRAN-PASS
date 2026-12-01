import type { Locale } from "@iran-pass/shared";

/**
 * In development the host must be the same as the website's ("localhost"), or the browser does not
 * send the admin session cookie.
 *
 * Empty in production unless configured: the API is then expected on the site's own origin.
 */
export const API_URL = (
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:3001" : "")
).replace(/\/$/, "");

export function currentVisasUrl(locale: Locale): string {
  return `${API_URL}/api/visa/current?lang=${locale}`;
}

export function changesListUrl(locale: Locale): string {
  return `${API_URL}/api/changes?lang=${locale}`;
}

export function changesUrl(slug: string, locale: Locale): string {
  return `${API_URL}/api/changes/${slug}?lang=${locale}`;
}

export function visaCountryUrl(iso2: string, locale: Locale): string {
  return `${API_URL}/api/visa/${iso2}?lang=${locale}`;
}
