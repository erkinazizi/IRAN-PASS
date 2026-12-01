import type { Config } from "@react-router/dev/config";
import { LOCALES } from "@iran-pass/shared";

export default {
  // Public pages are prerendered to static HTML. The server is still needed for the "/"
  // redirect, which reads the request's Cookie and Accept-Language headers.
  ssr: true,
  prerender: LOCALES.map((locale) => `/${locale}`),
} satisfies Config;
