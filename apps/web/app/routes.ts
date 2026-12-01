import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/root-redirect.ts"),
  route("admin", "routes/admin/layout.tsx", [
    index("routes/admin/index.ts"),
    route("snapshots", "routes/admin/snapshots.tsx"),
    route("snapshots/:id", "routes/admin/snapshot.tsx"),
    route("agencies", "routes/admin/agencies.tsx"),
    route("payments", "routes/admin/payments.tsx"),
    route("sponsorships", "routes/admin/sponsorships.tsx"),
    route("sponsor-settings", "routes/admin/sponsor-settings.tsx"),
    route("reports", "routes/admin/reports.tsx"),
  ]),
  route(":lang", "routes/$lang/layout.tsx", [
    index("routes/$lang/home.tsx"),
    route("countries", "routes/$lang/countries.tsx"),
    route("country/:slug", "routes/$lang/country.tsx"),
    route("changes", "routes/$lang/changes.tsx"),
    route("changes/:period", "routes/$lang/changes-period.tsx"),
    route("for-agencies", "routes/$lang/for-agencies.tsx"),
    route("agency", "routes/$lang/agency/layout.tsx", [
      index("routes/$lang/agency/overview.tsx"),
      route("profile", "routes/$lang/agency/profile.tsx"),
      route("buy", "routes/$lang/agency/buy.tsx"),
      route("payments", "routes/$lang/agency/payments.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
