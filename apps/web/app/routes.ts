import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/root-redirect.ts"),
  route("admin", "routes/admin/layout.tsx", [
    index("routes/admin/index.ts"),
    route("snapshots", "routes/admin/snapshots.tsx"),
    route("snapshots/:id", "routes/admin/snapshot.tsx"),
  ]),
  route(":lang", "routes/$lang/layout.tsx", [
    index("routes/$lang/home.tsx"),
    route("countries", "routes/$lang/countries.tsx"),
    route("country/:slug", "routes/$lang/country.tsx"),
    route("changes", "routes/$lang/changes.tsx"),
    route("changes/:period", "routes/$lang/changes-period.tsx"),
  ]),
] satisfies RouteConfig;
