import {
  type AdminPayment,
  type AdminSponsorship,
  type AgencyName,
  type AgencyPayment,
  type Currency,
  currencySchema,
  isFeaturedPosition,
  type Locale,
  MAX_OPEN_ORDERS,
  type OrderRequest,
  type OrderResponse,
  type Payment,
  PAYMENT_DUE_HOURS,
  type Sponsorship,
  sponsorshipMonthsSchema,
} from "@iran-pass/shared";
import { and, asc, count, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";

import type { Database } from "../db/client";
import {
  agencies,
  countries,
  files,
  paymentInstructions,
  payments,
  sponsorships,
} from "../db/schema";
import { addMonths } from "./dates";
import { AppError } from "./errors";
import { saveFile, toFileUrl } from "./files";
import type { PaymentGateway, PaymentResult } from "./payments/gateway";
import { MANUAL_GATEWAY_ID } from "./payments/manual";
import { findEligibleCountries, findGateway, findHolders, getSlotState, listPrices } from "./slots";
import type { DatabaseOrTransaction } from "./snapshots";

// Two agencies must never get the same slot, so everything that takes or frees one first locks its
// country. To avoid deadlocks, locks are always taken in this order: agency, countries (by code),
// payments (by id).

export async function lockAgency(tx: DatabaseOrTransaction, id: number) {
  const [agency] = await tx.select().from(agencies).where(eq(agencies.id, id)).for("no key update");
  if (!agency) throw new AppError("NOT_FOUND");
  return agency;
}

function lockCountries(tx: DatabaseOrTransaction, iso2s: readonly string[]) {
  return tx
    .select()
    .from(countries)
    .where(inArray(countries.iso2, [...iso2s]))
    .orderBy(asc(countries.iso2))
    .for("no key update");
}

async function lockPayment(tx: DatabaseOrTransaction, id: number) {
  const [payment] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, id))
    .for("no key update");
  if (!payment) throw new AppError("NOT_FOUND");
  return payment;
}

/** Frees the slots of orders that were not paid in time. Returns how many orders there were. */
export async function cancelOverdueOrders(tx: DatabaseOrTransaction, now: Date): Promise<number> {
  const overdue = await tx
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(eq(payments.status, "PENDING"), isNull(payments.receiptFileId), lte(payments.dueAt, now)),
    )
    .orderBy(asc(payments.id))
    .for("no key update");
  for (const { id } of overdue) await closeUnpaid(tx, id);
  return overdue.length;
}

async function closeUnpaid(
  tx: DatabaseOrTransaction,
  paymentId: number,
  values: Partial<typeof payments.$inferInsert> = {},
) {
  await tx
    .update(payments)
    .set({ ...values, status: "FAILED" })
    .where(eq(payments.id, paymentId));
  await tx
    .update(sponsorships)
    .set({ status: "CANCELLED" })
    .where(and(eq(sponsorships.paymentId, paymentId), eq(sponsorships.status, "PENDING_PAYMENT")));
}

/** Reserves the slots and starts the payment. They are not shown until it is paid. */
export async function createOrder(
  db: Database,
  gateways: readonly PaymentGateway[],
  agencyId: number,
  { currency, items }: OrderRequest,
  now = new Date(),
): Promise<OrderResponse> {
  const { payment, gateway } = await db.transaction(async (tx) => {
    const agency = await lockAgency(tx, agencyId);
    if (agency.status !== "VERIFIED") throw new AppError("AGENCY_NOT_VERIFIED");
    const gateway = await findGateway(tx, gateways, currency);
    if (!gateway) throw new AppError("CURRENCY_UNAVAILABLE");

    const iso2s = [...new Set(items.map(({ countryIso2 }) => countryIso2))];
    const locked = new Map((await lockCountries(tx, iso2s)).map((row) => [row.iso2, row]));
    await cancelOverdueOrders(tx, now);

    const [open] = await tx
      .select({ count: count() })
      .from(payments)
      .where(and(eq(payments.agencyId, agencyId), eq(payments.status, "PENDING")));
    if ((open?.count ?? 0) >= MAX_OPEN_ORDERS) throw new AppError("TOO_MANY_ORDERS");

    const eligible = await findEligibleCountries(tx);
    const holders = await findHolders(tx, iso2s, now);
    const prices = (await listPrices(tx)).filter((price) => price.currency === currency);
    const rows = items.map(({ countryIso2, position, months }) => {
      const country = locked.get(countryIso2);
      if (!country || !eligible.has(countryIso2)) throw new AppError("COUNTRY_NOT_ELIGIBLE");
      const { state, availableFrom } = getSlotState(
        holders.filter(
          (holder) => holder.countryIso2 === countryIso2 && holder.position === position,
        ),
        agencyId,
        now,
      );
      if (state === "taken" || position > country.maxSponsorSlots) {
        throw new AppError("SLOT_TAKEN");
      }
      const price = prices.find(
        (candidate) =>
          candidate.tier === country.tier &&
          candidate.isFeatured === isFeaturedPosition(position) &&
          candidate.months === months,
      );
      if (!price) throw new AppError("PRICE_MISSING");
      return {
        agencyId,
        countryIso2,
        position,
        isFeatured: isFeaturedPosition(position),
        months,
        startsAt: availableFrom,
        endsAt: addMonths(availableFrom, months),
        priceAmount: BigInt(price.amount),
        currency,
      };
    });

    const [payment] = await tx
      .insert(payments)
      .values({
        agencyId,
        amount: rows.reduce((total, { priceAmount }) => total + priceAmount, 0n),
        currency,
        gateway: gateway.id,
        createdAt: now,
        dueAt: new Date(now.getTime() + PAYMENT_DUE_HOURS * 60 * 60 * 1000),
      })
      .returning();
    if (!payment) throw new Error("The payment was not saved");
    await tx.insert(sponsorships).values(rows.map((row) => ({ ...row, paymentId: payment.id })));
    return { payment, gateway };
  });

  try {
    const { redirectUrl, gatewayRef } = await gateway.start({
      id: payment.id,
      amount: payment.amount,
      currency,
    });
    if (gatewayRef) {
      await db.update(payments).set({ gatewayRef }).where(eq(payments.id, payment.id));
    }
    return { paymentId: payment.id, redirectUrl };
  } catch (error) {
    // Nobody can pay this order, so do not keep its slots.
    await closeOpenPayment(db, payment.id);
    throw Object.assign(new AppError("GATEWAY_FAILED"), { cause: error });
  }
}

/** Locks a payment and its slots' countries, in the right order. */
async function lockOrder(tx: DatabaseOrTransaction, paymentId: number) {
  const items = await tx
    .select()
    .from(sponsorships)
    .where(eq(sponsorships.paymentId, paymentId))
    .orderBy(asc(sponsorships.id));
  if (items.length > 0) {
    await lockCountries(
      tx,
      items.map(({ countryIso2 }) => countryIso2),
    );
  }
  return { payment: await lockPayment(tx, paymentId), items };
}

interface SettleOptions {
  decidedBy?: number;
  gatewayRef?: string | null;
  rawCallback?: unknown;
}

/** Activates everything in an order. The agency gets the full time it paid for, from now. */
export async function settlePayment(
  db: Database,
  paymentId: number,
  { decidedBy, gatewayRef, rawCallback }: SettleOptions,
  now = new Date(),
): Promise<void> {
  await db.transaction(async (tx) => {
    const [found] = await tx
      .select({ agencyId: payments.agencyId })
      .from(payments)
      .where(eq(payments.id, paymentId));
    if (!found) throw new AppError("NOT_FOUND");
    const agency = await lockAgency(tx, found.agencyId);
    const { payment, items } = await lockOrder(tx, paymentId);
    if (payment.status !== "PENDING") throw new AppError("PAYMENT_NOT_OPEN");
    if (agency.status !== "VERIFIED") throw new AppError("AGENCY_NOT_VERIFIED");
    const eligible = await findEligibleCountries(tx);
    if (items.some(({ countryIso2 }) => !eligible.has(countryIso2))) {
      throw new AppError("COUNTRY_NOT_ELIGIBLE");
    }

    const holders = await findHolders(
      tx,
      items.map(({ countryIso2 }) => countryIso2),
      now,
    );
    for (const item of items) {
      // A renewal starts when the agency's current time ends, or now if that is over.
      const startsAt = holders
        .filter(
          (holder) =>
            holder.status === "ACTIVE" &&
            holder.countryIso2 === item.countryIso2 &&
            holder.position === item.position,
        )
        .reduce((latest, { endsAt }) => (endsAt > latest ? endsAt : latest), now);
      await tx
        .update(sponsorships)
        .set({ status: "ACTIVE", startsAt, endsAt: addMonths(startsAt, item.months) })
        .where(eq(sponsorships.id, item.id));
    }
    await tx
      .update(payments)
      .set({
        status: "PAID",
        paidAt: now,
        ...(decidedBy === undefined ? {} : { decidedBy }),
        ...(gatewayRef === undefined ? {} : { gatewayRef }),
        ...(rawCallback === undefined ? {} : { rawCallback }),
      })
      .where(eq(payments.id, paymentId));
  });
}

/** Saves what a gateway says about a payment. A repeated callback changes nothing. */
export async function applyPaymentResult(
  db: Database,
  gatewayId: string,
  result: PaymentResult,
): Promise<void> {
  const [payment] = await db.select().from(payments).where(eq(payments.id, result.paymentId));
  if (!payment || payment.gateway !== gatewayId) throw new AppError("NOT_FOUND");
  if (payment.status === "PAID" && result.isPaid && payment.gatewayRef === result.gatewayRef) {
    return;
  }
  const options = { gatewayRef: result.gatewayRef, rawCallback: result.raw };
  if (!result.isPaid) {
    await closeOpenPayment(db, payment.id, options);
    return;
  }
  // Paying less, or in another currency, must not activate anything.
  if (result.amount !== payment.amount || result.currency !== payment.currency) {
    throw new AppError("PAYMENT_NOT_OPEN");
  }
  await settlePayment(db, payment.id, options);
}

/** Closes an unpaid order and frees its slots. */
export async function closeOpenPayment(
  db: Database,
  paymentId: number,
  values: Partial<typeof payments.$inferInsert> = {},
): Promise<void> {
  await db.transaction(async (tx) => {
    const { payment } = await lockOrder(tx, paymentId);
    if (payment.status !== "PENDING") throw new AppError("PAYMENT_NOT_OPEN");
    await closeUnpaid(tx, paymentId, values);
  });
}

/** Agencies cannot cancel after uploading a receipt, because they may already have paid. */
export async function cancelOwnOrder(
  db: Database,
  agencyId: number,
  paymentId: number,
): Promise<void> {
  await db.transaction(async (tx) => {
    const { payment } = await lockOrder(tx, paymentId);
    if (payment.agencyId !== agencyId) throw new AppError("NOT_FOUND");
    if (payment.status !== "PENDING") throw new AppError("PAYMENT_NOT_OPEN");
    if (payment.receiptFileId) throw new AppError("RECEIPT_UPLOADED");
    await closeUnpaid(tx, paymentId);
  });
}

/** Keeps the order open until an admin decides. A new receipt replaces the old one. */
export async function saveReceipt(
  db: Database,
  agencyId: number,
  paymentId: number,
  data: Buffer,
  now = new Date(),
): Promise<void> {
  await db.transaction(async (tx) => {
    const payment = await lockPayment(tx, paymentId);
    if (payment.agencyId !== agencyId) throw new AppError("NOT_FOUND");
    if (
      payment.gateway !== MANUAL_GATEWAY_ID ||
      payment.status !== "PENDING" ||
      (!payment.receiptFileId && payment.dueAt <= now)
    ) {
      throw new AppError("PAYMENT_NOT_OPEN");
    }
    const receiptFileId = await saveFile(tx, agencyId, "RECEIPT", data);
    await tx.update(payments).set({ receiptFileId }).where(eq(payments.id, paymentId));
    if (payment.receiptFileId) await tx.delete(files).where(eq(files.id, payment.receiptFileId));
  });
}

/**
 * Records that an admin sent the money back by hand, and ends what it paid for. This never moves
 * money itself.
 */
export async function recordRefund(
  db: Database,
  paymentId: number,
  adminId: number,
): Promise<void> {
  await db.transaction(async (tx) => {
    const { payment } = await lockOrder(tx, paymentId);
    if (payment.status !== "PAID") throw new AppError("PAYMENT_NOT_OPEN");
    await tx
      .update(payments)
      .set({ status: "REFUNDED", decidedBy: adminId })
      .where(eq(payments.id, paymentId));
    await tx
      .update(sponsorships)
      .set({ status: "CANCELLED" })
      .where(and(eq(sponsorships.paymentId, paymentId), eq(sponsorships.status, "ACTIVE")));
  });
}

/** Ends one active sponsorship early. It does not change its payment. */
export async function cancelSponsorship(db: Database, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const [found] = await tx
      .select({ countryIso2: sponsorships.countryIso2 })
      .from(sponsorships)
      .where(eq(sponsorships.id, id));
    if (!found) throw new AppError("NOT_FOUND");
    await lockCountries(tx, [found.countryIso2]);
    const cancelled = await tx
      .update(sponsorships)
      .set({ status: "CANCELLED" })
      .where(and(eq(sponsorships.id, id), eq(sponsorships.status, "ACTIVE")))
      .returning({ id: sponsorships.id });
    if (cancelled.length === 0) throw new AppError("INVALID_STATUS");
  });
}

// Lists

type SponsorshipRow = typeof sponsorships.$inferSelect;
type CountryRow = typeof countries.$inferSelect;
const LIST_LIMIT = 500;

function toSponsorship(
  row: SponsorshipRow,
  country: CountryRow,
  eligible: ReadonlySet<string>,
  lang: Locale,
): Sponsorship {
  return {
    id: row.id,
    countryIso2: row.countryIso2,
    countryName: lang === "fa" ? country.nameFa : country.nameEn,
    position: row.position,
    isFeatured: row.isFeatured,
    months: sponsorshipMonthsSchema.parse(row.months),
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: row.status,
    amount: Number(row.priceAmount),
    currency: currencySchema.parse(row.currency),
    paymentId: row.paymentId,
    isCountryEligible: eligible.has(row.countryIso2),
  };
}

async function toPayments(
  db: Database,
  rows: readonly (typeof payments.$inferSelect)[],
  lang: Locale,
): Promise<Payment[]> {
  if (rows.length === 0) return [];
  const eligible = await findEligibleCountries(db);
  const items = await db
    .select({ sponsorship: sponsorships, country: countries })
    .from(sponsorships)
    .innerJoin(countries, eq(countries.iso2, sponsorships.countryIso2))
    .where(
      inArray(
        sponsorships.paymentId,
        rows.map(({ id }) => id),
      ),
    )
    .orderBy(asc(sponsorships.id));
  return rows.map((row) => ({
    id: row.id,
    amount: Number(row.amount),
    currency: currencySchema.parse(row.currency),
    gateway: row.gateway,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    dueAt: row.dueAt.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
    receiptUrl: row.receiptFileId && toFileUrl(row.receiptFileId),
    sponsorships: items
      .filter(({ sponsorship }) => sponsorship.paymentId === row.id)
      .map(({ sponsorship, country }) => toSponsorship(sponsorship, country, eligible, lang)),
  }));
}

export async function listAgencyPayments(
  db: Database,
  agencyId: number,
  lang: Locale,
): Promise<AgencyPayment[]> {
  const rows = await db
    .select()
    .from(payments)
    .where(eq(payments.agencyId, agencyId))
    .orderBy(desc(payments.id))
    .limit(LIST_LIMIT);
  const instructions = new Map<Currency, string>(
    (await db.select().from(paymentInstructions)).map((row) => [
      row.currency,
      lang === "fa" ? row.textFa : row.textEn,
    ]),
  );
  return (await toPayments(db, rows, lang)).map((payment) => ({
    ...payment,
    instructions:
      payment.status === "PENDING" && payment.gateway === MANUAL_GATEWAY_ID
        ? (instructions.get(payment.currency) ?? null)
        : null,
  }));
}

export async function listAgencySponsorships(
  db: Database,
  agencyId: number,
  lang: Locale,
): Promise<Sponsorship[]> {
  const rows = await db
    .select({ sponsorship: sponsorships, country: countries })
    .from(sponsorships)
    .innerJoin(countries, eq(countries.iso2, sponsorships.countryIso2))
    .where(eq(sponsorships.agencyId, agencyId))
    .orderBy(desc(sponsorships.id))
    .limit(LIST_LIMIT);
  const eligible = await findEligibleCountries(db);
  return rows.map(({ sponsorship, country }) =>
    toSponsorship(sponsorship, country, eligible, lang),
  );
}

export const toAgencyName = (row: AgencyName): AgencyName => ({
  id: row.id,
  nameFa: row.nameFa,
  nameEn: row.nameEn,
  status: row.status,
});

/** Payments that are waiting for a decision come first. */
export async function listAllPayments(db: Database): Promise<AdminPayment[]> {
  const rows = await db
    .select({ payment: payments, agency: agencies })
    .from(payments)
    .innerJoin(agencies, eq(agencies.id, payments.agencyId))
    .orderBy(desc(sql`${payments.status} = 'PENDING'`), desc(payments.id))
    .limit(LIST_LIMIT);
  const list = await toPayments(
    db,
    rows.map(({ payment }) => payment),
    "fa",
  );
  return list.flatMap((payment, index) => {
    const row = rows[index];
    if (!row) return [];
    return [{ ...payment, agency: toAgencyName(row.agency), reference: row.payment.gatewayRef }];
  });
}

export async function listAllSponsorships(db: Database): Promise<AdminSponsorship[]> {
  const rows = await db
    .select({ sponsorship: sponsorships, country: countries, agency: agencies })
    .from(sponsorships)
    .innerJoin(countries, eq(countries.iso2, sponsorships.countryIso2))
    .innerJoin(agencies, eq(agencies.id, sponsorships.agencyId))
    .orderBy(desc(sql`${sponsorships.status} = 'ACTIVE'`), desc(sponsorships.id))
    .limit(LIST_LIMIT);
  const eligible = await findEligibleCountries(db);
  return rows.map(({ sponsorship, country, agency }) => ({
    ...toSponsorship(sponsorship, country, eligible, "fa"),
    agency: toAgencyName(agency),
  }));
}
