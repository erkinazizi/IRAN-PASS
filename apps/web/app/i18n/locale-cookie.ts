import { isLocale, type Locale } from "@iran-pass/shared";

const NAME = "locale";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export function serializeLocaleCookie(locale: Locale, secure: boolean): string {
  const cookie = `${NAME}=${locale}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax`;
  return secure ? `${cookie}; Secure` : cookie;
}

export function parseLocaleCookie(header: string | null): Locale | null {
  for (const pair of header?.split(";") ?? []) {
    const [name, value] = pair.trim().split("=");
    if (name === NAME && isLocale(value)) return value;
  }
  return null;
}
