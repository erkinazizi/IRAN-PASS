import type {
  AdminSponsorSettings,
  SponsorshipPrice,
  updateCountrySlotsRequestSchema,
  updatePaymentInstructionsRequestSchema,
} from "@iran-pass/shared";
import { asc, eq } from "drizzle-orm";
import type { z } from "zod";

import type { Database } from "../db/client";
import { countries, paymentInstructions, sponsorshipPrices } from "../db/schema";
import { AppError } from "./errors";
import { listPrices } from "./slots";

export async function getSponsorSettings(db: Database): Promise<AdminSponsorSettings> {
  return {
    prices: await listPrices(db),
    instructions: await db
      .select()
      .from(paymentInstructions)
      .orderBy(asc(paymentInstructions.currency)),
    countries: await db
      .select({
        iso2: countries.iso2,
        nameFa: countries.nameFa,
        nameEn: countries.nameEn,
        tier: countries.tier,
        maxSponsorSlots: countries.maxSponsorSlots,
      })
      .from(countries)
      .orderBy(asc(countries.iso2)),
  };
}

/** Orders keep the price they were made with. */
export async function replacePrices(
  db: Database,
  prices: readonly SponsorshipPrice[],
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(sponsorshipPrices);
    if (prices.length === 0) return;
    await tx
      .insert(sponsorshipPrices)
      .values(prices.map((price) => ({ ...price, amount: BigInt(price.amount) })));
  });
}

export async function savePaymentInstructions(
  db: Database,
  { currency, textFa, textEn }: z.output<typeof updatePaymentInstructionsRequestSchema>,
): Promise<void> {
  if (textFa === null || textEn === null) {
    await db.delete(paymentInstructions).where(eq(paymentInstructions.currency, currency));
    return;
  }
  await db
    .insert(paymentInstructions)
    .values({ currency, textFa, textEn })
    .onConflictDoUpdate({ target: paymentInstructions.currency, set: { textFa, textEn } });
}

/** Fewer slots only affect new purchases: sponsorships that were already bought stay. */
export async function updateCountrySlots(
  db: Database,
  iso2: string,
  values: z.output<typeof updateCountrySlotsRequestSchema>,
): Promise<void> {
  const updated = await db
    .update(countries)
    .set(values)
    .where(eq(countries.iso2, iso2))
    .returning({ iso2: countries.iso2 });
  if (updated.length === 0) throw new AppError("NOT_FOUND");
}
