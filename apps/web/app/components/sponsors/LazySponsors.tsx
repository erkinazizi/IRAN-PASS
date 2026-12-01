import { SPONSORED_STATUSES, type VisaStatus } from "@iran-pass/shared";
import { lazy, Suspense } from "react";

import { useHydrated } from "~/lib/use-hydrated";

const SponsorSection = lazy(() => import("./SponsorSection"));

interface LazySponsorsProps {
  iso2: string;
  name: string;
  status: VisaStatus;
  heading: "h2" | "h3";
  className?: string;
}

/** Loads the sponsors in the browser, and only for countries that can have any. */
export function LazySponsors({ status, ...props }: LazySponsorsProps) {
  const isHydrated = useHydrated();
  if (!isHydrated || !SPONSORED_STATUSES.includes(status)) return null;
  return (
    <Suspense>
      <SponsorSection {...props} />
    </Suspense>
  );
}
