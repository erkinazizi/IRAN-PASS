import { redirect } from "react-router";

import { resolveLocale } from "~/i18n/resolve-locale";

import type { Route } from "./+types/root-redirect";

export function loader({ request }: Route.LoaderArgs) {
  const locale = resolveLocale(
    request.headers.get("Cookie"),
    request.headers.get("Accept-Language"),
  );

  return redirect(`/${locale}${new URL(request.url).search}`, {
    headers: {
      // The target depends on the visitor, so no shared cache may store it.
      "Cache-Control": "private, no-store",
      Vary: "Cookie, Accept-Language",
    },
  });
}
