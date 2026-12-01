import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import vazirmatnArabic from "@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2?url";
import { type Locale, LOCALE_DIRECTION } from "@iran-pass/shared";
import type { ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";
import { MotionRoot } from "./components/motion/MotionRoot";
import { SiteShell } from "./components/ui/site-shell";
import { getI18n } from "./i18n/i18n";
import { useLocale } from "./i18n/use-locale";
import { THEME_SCRIPT } from "./lib/theme";
import "./styles/app.css";

/** Only the active language's font is preloaded. */
const PRELOAD_FONT: Record<Locale, string> = {
  fa: vazirmatnArabic,
  en: interLatin,
};

export function Layout({ children }: { children: ReactNode }) {
  const locale = useLocale();

  return (
    // THEME_SCRIPT may set data-theme before React starts.
    <html lang={locale} dir={LOCALE_DIRECTION[locale]} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link
          rel="preload"
          href={PRELOAD_FONT[locale]}
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <Meta />
        <Links />
      </head>
      <body className="bg-canvas text-ink antialiased">
        <I18nextProvider i18n={getI18n(locale)}>
          <MotionRoot>{children}</MotionRoot>
        </I18nextProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const { t } = useTranslation();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const title = notFound ? t("error.notFoundTitle") : t("error.genericTitle");

  return (
    <SiteShell>
      <title>{title}</title>
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-4 text-muted">
        {notFound ? t("error.notFoundBody") : t("error.genericBody")}
      </p>
    </SiteShell>
  );
}
