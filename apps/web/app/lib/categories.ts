import { VisaStatus } from "@iran-pass/shared";

import type { Place } from "./places";

/** Filter groups, in display order. E-visa and ETA share a color, so they share a group. */
export const STATUS_GROUPS = [
  "visa-free",
  "on-arrival",
  "online",
  "required",
  "no-admission",
  "unknown",
] as const;

export type StatusGroup = (typeof STATUS_GROUPS)[number];

/** How a place is drawn. The home country is not a visa status. */
export type Category = StatusGroup | "home";

const GROUP_OF_STATUS: Record<VisaStatus, StatusGroup> = {
  [VisaStatus.VISA_FREE]: "visa-free",
  [VisaStatus.VISA_ON_ARRIVAL]: "on-arrival",
  [VisaStatus.E_VISA]: "online",
  [VisaStatus.ETA]: "online",
  [VisaStatus.VISA_REQUIRED]: "required",
  [VisaStatus.NO_ADMISSION]: "no-admission",
  [VisaStatus.UNKNOWN]: "unknown",
};

export function isStatusGroup(value: unknown): value is StatusGroup {
  return (STATUS_GROUPS as readonly unknown[]).includes(value);
}

/** A map shape that matches no place has no data. */
export function categoryOf(place: Pick<Place, "status"> | null): Category {
  if (!place) return "unknown";
  return place.status ? GROUP_OF_STATUS[place.status] : "home";
}

/** With no filter everything matches. */
export function matchesFilter(
  place: Pick<Place, "status"> | null,
  filter: StatusGroup | null,
): boolean {
  return filter === null || categoryOf(place) === filter;
}

export function countByGroup(places: readonly Place[]): Record<StatusGroup, number> {
  const counts = Object.fromEntries(STATUS_GROUPS.map((group) => [group, 0])) as Record<
    StatusGroup,
    number
  >;
  for (const place of places) {
    const category = categoryOf(place);
    if (category !== "home") counts[category] += 1;
  }
  return counts;
}
