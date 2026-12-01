import type { Config } from "@react-router/dev/config";
import { LOCALES } from "@iran-pass/shared";

import { getSiteData } from "./app/lib/site-data.server";
import { listPages } from "./scripts/seo-files";

export default {
  // Public pages are prerendered to static HTML. The server is still needed for the "/"
  // redirect, which reads the request's Cookie and Accept-Language headers.
  ssr: true,
  // Send all routes with the page. By default the router asks the server about each new path
  // first, so even selecting a country or switching language would wait for the network.
  routeDiscovery: { mode: "initial" },
  async prerender() {
    const pages = listPages(await getSiteData());
    return LOCALES.flatMap((locale) => pages.map((page) => page(locale).replace(/\/$/, "")));
  },
} satisfies Config;
