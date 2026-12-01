import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/root-redirect.ts"),
  route(":lang", "routes/$lang/layout.tsx", [
    index("routes/$lang/home.tsx"),
    route("countries", "routes/$lang/countries.tsx"),
    route("country/:slug", "routes/$lang/country.tsx"),
  ]),
] satisfies RouteConfig;
