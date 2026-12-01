import { isLocale } from "@iran-pass/shared";
import { data, Outlet } from "react-router";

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

export default function LangLayout() {
  return (
    <SiteShell>
      <Outlet />
    </SiteShell>
  );
}
