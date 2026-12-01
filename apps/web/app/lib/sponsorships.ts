import {
  type AgencyStatsResponse,
  type Currency,
  isFeaturedPosition,
  type Locale,
  type Payment,
  type PaymentStatus,
  REMINDER_DAYS,
  type Sponsorship,
  type SponsorshipStatus,
} from "@iran-pass/shared";
import type { TFunction } from "i18next";

import { formatNumber } from "~/i18n/format";

type AgencyText = TFunction<"agency">;

export function formatMoney(
  t: AgencyText,
  locale: Locale,
  amount: number,
  currency: Currency,
): string {
  return t(`currency.${currency}`, { amount: formatNumber(locale, amount) });
}

export function formatMonths(t: AgencyText, locale: Locale, months: number): string {
  return t("months", { count: months, formatted: formatNumber(locale, months) });
}

export function formatSlot(t: AgencyText, locale: Locale, position: number): string {
  return t("slot", {
    type: isFeaturedPosition(position) ? t("featured") : t("normal"),
    position: formatNumber(locale, position),
  });
}

export function formatPurchase(
  t: AgencyText,
  locale: Locale,
  { position, months }: Pick<Sponsorship, "position" | "months">,
): string {
  return t("slotWithMonths", {
    slot: formatSlot(t, locale, position),
    months: formatMonths(t, locale, months),
  });
}

/** What visitors see, which can be different from the saved status. */
export function getSponsorshipState(
  { status, startsAt, endsAt, isCountryEligible }: Sponsorship,
  now: Date,
): SponsorshipStatus | "HIDDEN" | "SCHEDULED" {
  if (status !== "ACTIVE") return status;
  // The daily job may not have run yet.
  if (new Date(endsAt) <= now) return "EXPIRED";
  if (!isCountryEligible) return "HIDDEN";
  return new Date(startsAt) > now ? "SCHEDULED" : status;
}

export function getPaymentState({
  status,
  receiptUrl,
}: Pick<Payment, "status" | "receiptUrl">): PaymentStatus | "REVIEW" {
  return status === "PENDING" && receiptUrl ? "REVIEW" : status;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Slots that end soon and have not been renewed. */
export function findEndingSoon(sponsorships: readonly Sponsorship[], now: Date): Sponsorship[] {
  return sponsorships.filter((sponsorship) => {
    if (getSponsorshipState(sponsorship, now) !== "ACTIVE") return false;
    if (new Date(sponsorship.endsAt).getTime() - now.getTime() > REMINDER_DAYS * DAY_MS) {
      return false;
    }
    return !sponsorships.some(
      (other) =>
        other.status === "ACTIVE" &&
        other.countryIso2 === sponsorship.countryIso2 &&
        other.position === sponsorship.position &&
        other.startsAt >= sponsorship.endsAt,
    );
  });
}

type StatsRow = AgencyStatsResponse["rows"][number];
export type StatsTotal = Pick<StatsRow, "impressions" | "clicks">;

export function sumStats(rows: readonly StatsTotal[]): StatsTotal {
  return rows.reduce<StatsTotal>(
    (total, { impressions, clicks }) => ({
      impressions: total.impressions + impressions,
      clicks: total.clicks + clicks,
    }),
    { impressions: 0, clicks: 0 },
  );
}

/** Adds up rows with the same country or day, in their original order. */
export function groupStats(
  rows: readonly StatsRow[],
  key: "date" | "countryIso2",
): (StatsTotal & { key: string })[] {
  const groups = new Map<string, StatsRow[]>();
  for (const row of rows) groups.set(row[key], [...(groups.get(row[key]) ?? []), row]);
  return [...groups].map(([value, group]) => ({ key: value, ...sumStats(group) }));
}

/** Null without views, because there is nothing to compare the clicks with. */
export function getClickRate({ impressions, clicks }: StatsTotal): number | null {
  return impressions === 0 ? null : clicks / impressions;
}
