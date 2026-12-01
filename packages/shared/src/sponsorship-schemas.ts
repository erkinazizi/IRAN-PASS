import { z } from "zod";

import { emailSchema, idParamsSchema, optionalText, passwordSchema } from "./admin-schemas";
import { iso2Schema, langQuerySchema, localeSchema } from "./schemas";
import {
  AGENCY_LANGUAGES,
  AGENCY_STATUSES,
  CURRENCIES,
  MAX_ORDER_ITEMS,
  PAYMENT_STATUSES,
  REPORT_REASONS,
  SLOT_TIERS,
  SPONSORSHIP_MONTHS,
  SPONSORSHIP_STATUSES,
  STATS_DAYS,
} from "./sponsorship";

const id = idParamsSchema.shape.id;
const amountSchema = z.int().positive().max(1e15);
const positionSchema = z.int().min(1).max(20);
export const sponsorshipMonthsSchema = z.literal(SPONSORSHIP_MONTHS);
export const currencySchema = z.enum(CURRENCIES);
const slotTierSchema = z.enum(SLOT_TIERS);

/** English pages must never show Persian text, so English fields cannot contain any. */
const hasNoPersian = (text: string | null) => !text || !/\p{Script=Arabic}/u.test(text);
const englishOnly = { error: "This field must be in English" };

const nameSchema = z.string().trim().min(2).max(100);
const nameEnSchema = nameSchema.refine(hasNoPersian, englishOnly);

// Public requests

export const impressionRequestSchema = z.object({
  sponsorshipIds: z
    .array(
      z
        .int()
        .positive()
        .max(2 ** 31 - 1),
    )
    .min(1)
    .max(20),
});

export const reportRequestSchema = z.object({
  sponsorshipId: z
    .int()
    .positive()
    .max(2 ** 31 - 1),
  reason: z.enum(REPORT_REASONS),
  details: optionalText(2000),
});

export const fileParamsSchema = z.object({ id: z.uuid() });

export const gatewayParamsSchema = z.object({ gateway: z.string().regex(/^[a-z0-9-]{1,40}$/) });

// Agency requests

export const agencyRegisterRequestSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  locale: localeSchema,
  nameFa: nameSchema,
  nameEn: nameEnSchema,
});

export const agencyProfileSchema = z.object({
  nameFa: nameSchema,
  nameEn: nameEnSchema,
  /** Visitors who click the sponsor go here. */
  websiteUrl: z
    .url({ protocol: /^https?$/, hostname: z.regexes.domain })
    .max(500)
    .nullable(),
  phone: optionalText(50),
  telegram: optionalText(100),
  instagram: optionalText(100),
  city: optionalText(100),
  licenseNumber: optionalText(100),
  descriptionFa: optionalText(300),
  descriptionEn: optionalText(300).refine(hasNoPersian, englishOnly),
  languages: z
    .array(z.enum(AGENCY_LANGUAGES))
    .max(AGENCY_LANGUAGES.length)
    .transform((languages) => [...new Set(languages)]),
  /** The language of emails to the agency. */
  locale: localeSchema,
});

export const slotsQuerySchema = langQuerySchema.extend({
  country: z.string().toUpperCase().pipe(iso2Schema),
});

export const orderRequestSchema = z.object({
  currency: currencySchema,
  items: z
    .array(
      z.object({
        countryIso2: iso2Schema,
        position: positionSchema,
        months: sponsorshipMonthsSchema,
      }),
    )
    .min(1)
    .max(MAX_ORDER_ITEMS)
    .refine(
      (items) =>
        new Set(items.map((item) => `${item.countryIso2}-${item.position}`)).size === items.length,
      { error: "Each slot can be in an order only once" },
    ),
});

export const statsQuerySchema = langQuerySchema.extend({
  days: z.coerce.number().pipe(z.literal(STATS_DAYS)).default(30),
});

// Admin requests

/** The version the admin looked at. An agency may have changed its profile since then. */
export const verifyAgencyRequestSchema = z.object({ revision: id });

export const markPaidRequestSchema = z.object({
  /** The bank's or blockchain's reference. */
  reference: optionalText(200),
});

export const sponsorshipPriceSchema = z.object({
  tier: slotTierSchema,
  isFeatured: z.boolean(),
  months: sponsorshipMonthsSchema,
  currency: currencySchema,
  amount: amountSchema,
});

const priceKey = (price: Omit<z.infer<typeof sponsorshipPriceSchema>, "amount">) =>
  [price.tier, price.isFeatured, price.months, price.currency].join();

/** Replaces every price. A slot without a price cannot be bought. */
export const updatePricesRequestSchema = z.object({
  prices: z
    .array(sponsorshipPriceSchema)
    .max(SLOT_TIERS.length * 2 * SPONSORSHIP_MONTHS.length * CURRENCIES.length)
    .refine((prices) => new Set(prices.map(priceKey)).size === prices.length, {
      error: "There can be only one price for each combination",
    }),
});

/** Empty text in both languages turns off manual payments in that currency. */
export const updatePaymentInstructionsRequestSchema = z
  .object({
    currency: currencySchema,
    textFa: optionalText(2000),
    textEn: optionalText(2000).refine(hasNoPersian, englishOnly),
  })
  .refine(({ textFa, textEn }) => (textFa === null) === (textEn === null), {
    error: "Payment instructions are needed in both languages",
  });

export const updateCountrySlotsRequestSchema = z.object({
  tier: slotTierSchema,
  maxSponsorSlots: z.int().min(0).max(20),
});

export const countryParamsSchema = z.object({ iso2: iso2Schema });

// Responses

export const pricesResponseSchema = z.object({ prices: z.array(sponsorshipPriceSchema) });

export const agencySchema = agencyProfileSchema.extend({
  id: z.int(),
  email: z.string(),
  status: z.enum(AGENCY_STATUSES),
  logoUrl: z.string().nullable(),
  licenseDocUrl: z.string().nullable(),
});

export const adminAgencySchema = agencySchema.extend({
  revision: z.int(),
  verifiedAt: z.iso.datetime().nullable(),
  /** What is still needed before the agency can be verified. */
  missing: z.array(z.enum(["websiteUrl", "license"])),
  openReports: z.int().nonnegative(),
});

export const sponsorCountrySchema = z.object({
  iso2: iso2Schema,
  name: z.string(),
  tier: slotTierSchema,
});

export const slotsResponseSchema = z.object({
  country: sponsorCountrySchema,
  slots: z.array(
    z.object({
      position: positionSchema,
      isFeatured: z.boolean(),
      /** "renewal": the agency has this slot now, and can buy the time after that. */
      state: z.enum(["free", "renewal", "taken"]),
      /** When a new purchase starts, or when a taken slot is free. Null if that is not known. */
      availableFrom: z.iso.datetime().nullable(),
    }),
  ),
  /** Only prices that can be paid right now. */
  prices: z.array(sponsorshipPriceSchema.omit({ tier: true })),
});

const sponsorshipSchema = z.object({
  id: z.int(),
  countryIso2: iso2Schema,
  countryName: z.string(),
  position: positionSchema,
  isFeatured: z.boolean(),
  months: sponsorshipMonthsSchema,
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: z.enum(SPONSORSHIP_STATUSES),
  amount: z.int(),
  currency: currencySchema,
  paymentId: z.int().nullable(),
  /**
   * The country's visa status changed, so it has no sponsors now. A paid sponsorship is then not
   * shown.
   */
  isCountryEligible: z.boolean(),
});

const paymentSchema = z.object({
  id: z.int(),
  amount: z.int(),
  currency: currencySchema,
  gateway: z.string(),
  status: z.enum(PAYMENT_STATUSES),
  createdAt: z.iso.datetime(),
  /** Ignored once there is a receipt. */
  dueAt: z.iso.datetime(),
  paidAt: z.iso.datetime().nullable(),
  receiptUrl: z.string().nullable(),
  sponsorships: z.array(sponsorshipSchema),
});

export const agencyPaymentSchema = paymentSchema.extend({
  /** How to pay, in the requested language. Only for payments that are still open. */
  instructions: z.string().nullable(),
});

export const orderResponseSchema = z.object({
  paymentId: z.int(),
  /** Where to pay. Null if the agency pays by hand and then uploads a receipt. */
  redirectUrl: z.string().nullable(),
});

export const agencyStatsResponseSchema = z.object({
  days: z.literal(STATS_DAYS),
  countries: z.array(z.object({ iso2: iso2Schema, name: z.string() })),
  /** One row for each country and day (in Tehran) with any activity. Newest first. */
  rows: z.array(
    z.object({
      date: z.iso.date(),
      countryIso2: iso2Schema,
      impressions: z.int().nonnegative(),
      clicks: z.int().nonnegative(),
    }),
  ),
});

const agencyNameSchema = z.object({
  id: z.int(),
  nameFa: z.string(),
  nameEn: z.string(),
  status: z.enum(AGENCY_STATUSES),
});

export const adminPaymentSchema = paymentSchema.extend({
  agency: agencyNameSchema,
  reference: z.string().nullable(),
});

export const adminSponsorshipSchema = sponsorshipSchema.extend({ agency: agencyNameSchema });

export const adminReportSchema = z.object({
  id: z.int(),
  agency: agencyNameSchema,
  reason: z.enum(REPORT_REASONS),
  details: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const adminSponsorSettingsSchema = z.object({
  prices: z.array(sponsorshipPriceSchema),
  instructions: z.array(
    z.object({ currency: currencySchema, textFa: z.string(), textEn: z.string() }),
  ),
  countries: z.array(
    z.object({
      iso2: iso2Schema,
      nameFa: z.string(),
      nameEn: z.string(),
      tier: slotTierSchema,
      maxSponsorSlots: z.int(),
    }),
  ),
});

export type AgencyRegisterRequest = z.input<typeof agencyRegisterRequestSchema>;
export type AgencyProfile = z.output<typeof agencyProfileSchema>;
export type Agency = z.infer<typeof agencySchema>;
export type AdminAgency = z.infer<typeof adminAgencySchema>;
export type SponsorCountry = z.infer<typeof sponsorCountrySchema>;
export type SponsorshipPrice = z.infer<typeof sponsorshipPriceSchema>;
export type PricesResponse = z.infer<typeof pricesResponseSchema>;
export type SlotsResponse = z.infer<typeof slotsResponseSchema>;
export type OrderRequest = z.infer<typeof orderRequestSchema>;
export type OrderResponse = z.infer<typeof orderResponseSchema>;
export type Sponsorship = z.infer<typeof sponsorshipSchema>;
export type Payment = z.infer<typeof paymentSchema>;
export type AgencyPayment = z.infer<typeof agencyPaymentSchema>;
export type AgencyStatsResponse = z.infer<typeof agencyStatsResponseSchema>;
export type AdminPayment = z.infer<typeof adminPaymentSchema>;
export type AdminSponsorship = z.infer<typeof adminSponsorshipSchema>;
export type AdminReport = z.infer<typeof adminReportSchema>;
export type AdminSponsorSettings = z.infer<typeof adminSponsorSettingsSchema>;
export type AgencyName = z.infer<typeof agencyNameSchema>;
export type ReportRequest = z.input<typeof reportRequestSchema>;
