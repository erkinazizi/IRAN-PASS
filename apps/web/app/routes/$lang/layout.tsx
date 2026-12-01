import { isLocale, type Locale } from "@iran-pass/shared";
import { data, Outlet, useMatches } from "react-router";

import { SiteShell } from "~/components/ui/site-shell";

import type { Route } from "./+types/layout";

function assertLocale(lang: string) {
  if (!isLocale(lang)) throw data(null, { status: 404 });
  return null;
}

export function loader({ params }: Route.LoaderArgs) {
  return assertLocale(params.lang);
}

// Same check in the browser, so switching language needs no request to the server.
export function clientLoader({ params }: Route.ClientLoaderArgs) {
  return assertLocale(params.lang);
}

/** A page's loader returns `paths` if its address is not the same in both languages. */
function findPaths(loaderData: unknown): Record<Locale, string> | undefined {
  if (typeof loaderData !== "object" || loaderData === null) return undefined;
  return (loaderData as { paths?: Record<Locale, string> }).paths;
}

export default function LangLayout() {
  const paths = useMatches()
    .map((match) => findPaths(match.loaderData))
    .find(Boolean);

  return (
    <SiteShell paths={paths}>
      <Outlet />
    </SiteShell>
  );
}
