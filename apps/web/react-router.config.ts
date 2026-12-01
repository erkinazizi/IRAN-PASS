import type { Config } from "@react-router/dev/config";
import { LOCALES } from "@iran-pass/shared";

import { getSiteData } from "./app/lib/site-data.server";
import { countriesPath, countryPath, homePath } from "./app/lib/site-paths";

export default {
  // Public pages are prerendered to static HTML. The server is still needed for the "/"
  // redirect, which reads the request's Cookie and Accept-Language headers.
  ssr: true,
  // Send all routes with the page. By default the router asks the server about each new path
  // first, so even selecting a country or switching language would wait for the network.
  routeDiscovery: { mode: "initial" },
  async prerender() {
    const { countries } = await getSiteData();
    return LOCALES.flatMap((locale) => [
      homePath(locale),
      countriesPath(locale),
      ...countries.map(({ slug }) => countryPath(locale, slug)),
    ]).map((path) => path.replace(/\/$/, ""));
  },
} satisfies Config;
