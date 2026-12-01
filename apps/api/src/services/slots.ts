import {
  type Currency,
  FEATURED_POSITION,
  type Locale,
  SPONSORED_STATUSES,
  type SlotsResponse,
  type SponsorCountry,
  type SponsorshipPrice,
  sponsorshipPriceSchema,
} from "@iran-pass/shared";
import { and, asc, eq, gt, inArray, isNotNull, or } from "drizzle-orm";

import type { Database } from "../db/client";
import { countries, payments, sponsorshipPrices, sponsorships, visaEntries } from "../db/schema";
import { AppError } from "./errors";
import type { PaymentGateway } from "./payments/gateway";
import { type DatabaseOrTransaction, findLatestPublishedSnapshot } from "./snapshots";

type CountryRow = typeof countries.$inferSelect;

export const isFeatured = (position: number) => position === FEATURED_POSITION;

/** The countries that have sponsors, according to the published snapshot. */
export async function findEligibleCountries(db: DatabaseOrTransaction): Promise<Set<string>> {
  const snapshot = await findLatestPublishedSnapshot(db);
  if (!snapshot) return new Set();
  const rows = await db
    .select({ iso2: visaEntries.countryIso2 })
    .from(visaEntries)
    .where(
      and(
        eq(visaEntries.snapshotId, snapshot.id),
        inArray(visaEntries.status, [...SPONSORED_STATUSES]),
      ),
    );
  return new Set(rows.map(({ iso2 }) => iso2));
}

/** Purchases that keep a slot: active or future ones, and orders that can still be paid. */
export async function findHolders(
  db: DatabaseOrTransaction,
  countryIso2s: readonly string[],
  now: Date,
) {
  return db
    .select({
      id: sponsorships.id,
      agencyId: sponsorships.agencyId,
      countryIso2: sponsorships.countryIso2,
      position: sponsorships.position,
      status: sponsorships.status,
      startsAt: sponsorships.startsAt,
      endsAt: sponsorships.endsAt,
    })
    .from(sponsorships)
    .leftJoin(payments, eq(payments.id, sponsorships.paymentId))
    .where(
      and(
        inArray(sponsorships.countryIso2, [...countryIso2s]),
        or(
          and(eq(sponsorships.status, "ACTIVE"), gt(sponsorships.endsAt, now)),
          and(
            eq(sponsorships.status, "PENDING_PAYMENT"),
            or(gt(payments.dueAt, now), isNotNull(payments.receiptFileId)),
          ),
        ),
      ),
    );
}

export type SlotHolder = Pick<
  Awaited<ReturnType<typeof findHolders>>[number],
  "agencyId" | "status" | "startsAt" | "endsAt"
>;

export type SlotState =
  | { state: "free" | "renewal"; availableFrom: Date }
  | { state: "taken"; availableFrom: Date | null };

/** Whether an agency can buy a slot, given everyone who keeps it. */
export function getSlotState(
  holders: readonly SlotHolder[],
  agencyId: number,
  now: Date,
): SlotState {
  const [first] = holders;
  if (!first) return { state: "free", availableFrom: now };
  // Only one renewal at a time: after that there are two holders.
  if (
    holders.length === 1 &&
    first.agencyId === agencyId &&
    first.status === "ACTIVE" &&
    first.startsAt <= now
  ) {
    return { state: "renewal", availableFrom: first.endsAt };
  }
  const isCertain = holders.every(({ status }) => status === "ACTIVE");
  const lastEnd = Math.max(...holders.map(({ endsAt }) => endsAt.getTime()));
  return { state: "taken", availableFrom: isCertain ? new Date(lastEnd) : null };
}

export async function listPrices(db: DatabaseOrTransaction): Promise<SponsorshipPrice[]> {
  const rows = await db
    .select()
    .from(sponsorshipPrices)
    .orderBy(
      asc(sponsorshipPrices.currency),
      asc(sponsorshipPrices.tier),
      asc(sponsorshipPrices.isFeatured),
      asc(sponsorshipPrices.months),
    );
  return rows.map((row) => sponsorshipPriceSchema.parse({ ...row, amount: Number(row.amount) }));
}

export async function findGateway(
  db: DatabaseOrTransaction,
  gateways: readonly PaymentGateway[],
  currency: Currency,
): Promise<PaymentGateway | null> {
  for (const gateway of gateways) {
    if ((await gateway.getCurrencies(db)).includes(currency)) return gateway;
  }
  return null;
}

/** Prices in currencies that can be paid right now. */
export async function listPayablePrices(
  db: DatabaseOrTransaction,
  gateways: readonly PaymentGateway[],
): Promise<SponsorshipPrice[]> {
  const currencies = await Promise.all(gateways.map((gateway) => gateway.getCurrencies(db)));
  const payable = new Set(currencies.flat());
  return (await listPrices(db)).filter(({ currency }) => payable.has(currency));
}

const toSponsorCountry = (row: CountryRow, lang: Locale): SponsorCountry => ({
  iso2: row.iso2,
  name: lang === "fa" ? row.nameFa : row.nameEn,
  tier: row.tier,
});

/** Every country that has at least one slot for sponsors, whether or not it is free. */
export async function listSponsorCountries(db: Database, lang: Locale): Promise<SponsorCountry[]> {
  const eligible = await findEligibleCountries(db);
  if (eligible.size === 0) return [];
  const rows = await db
    .select()
    .from(countries)
    .where(and(inArray(countries.iso2, [...eligible]), gt(countries.maxSponsorSlots, 0)));
  const collator = new Intl.Collator(lang);
  return rows
    .map((row) => toSponsorCountry(row, lang))
    .sort((a, b) => collator.compare(a.name, b.name));
}

export async function getSlots(
  db: Database,
  gateways: readonly PaymentGateway[],
  agencyId: number,
  iso2: string,
  lang: Locale,
  now = new Date(),
): Promise<SlotsResponse> {
  const [country] = await db.select().from(countries).where(eq(countries.iso2, iso2));
  if (!country) throw new AppError("NOT_FOUND");
  if (!(await findEligibleCountries(db)).has(iso2)) throw new AppError("COUNTRY_NOT_ELIGIBLE");

  const holders = await findHolders(db, [iso2], now);
  const prices = await listPayablePrices(db, gateways);
  return {
    country: toSponsorCountry(country, lang),
    slots: Array.from({ length: country.maxSponsorSlots }, (_, index) => {
      const position = index + 1;
      const { state, availableFrom } = getSlotState(
        holders.filter((holder) => holder.position === position),
        agencyId,
        now,
      );
      return {
        position,
        isFeatured: isFeatured(position),
        state,
        availableFrom: availableFrom?.toISOString() ?? null,
      };
    }),
    prices: prices
      .filter(({ tier }) => tier === country.tier)
      .map(({ isFeatured, months, currency, amount }) => ({
        isFeatured,
        months,
        currency,
        amount,
      })),
  };
}
