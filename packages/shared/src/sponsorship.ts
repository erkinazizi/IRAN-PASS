import { VisaStatus } from "./visa-status";

export const SLOT_TIERS = ["A", "B", "C"] as const;
export const SPONSORSHIP_MONTHS = [1, 3, 6, 12] as const;
/** Amounts are always whole units: rials, or whole USDT. */
export const CURRENCIES = ["IRR", "USDT"] as const;

export const AGENCY_STATUSES = ["PENDING", "VERIFIED", "SUSPENDED", "REJECTED"] as const;
export const SPONSORSHIP_STATUSES = ["PENDING_PAYMENT", "ACTIVE", "EXPIRED", "CANCELLED"] as const;
export const PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED", "REFUNDED"] as const;

/** Languages an agency can say that it supports. */
export const AGENCY_LANGUAGES = [
  "fa",
  "en",
  "ar",
  "tr",
  "ru",
  "de",
  "fr",
  "es",
  "it",
  "zh",
] as const;

export const REPORT_REASONS = ["fraud", "false-information", "broken-link", "other"] as const;

/** The top slot is the featured one. */
export const FEATURED_POSITION = 1;
/** How long an unpaid order keeps its slots. A receipt keeps them until an admin decides. */
export const PAYMENT_DUE_HOURS = 72;
export const MAX_OPEN_ORDERS = 5;
export const MAX_ORDER_ITEMS = 10;
export const REMINDER_DAYS = 7;
export const STATS_DAYS = [7, 30, 90] as const;

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_LOGO_BYTES = 1024 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg"] as const;
export const DOCUMENT_TYPES = ["application/pdf", ...LOGO_TYPES] as const;

export type SlotTier = (typeof SLOT_TIERS)[number];
export type SponsorshipMonths = (typeof SPONSORSHIP_MONTHS)[number];
export type Currency = (typeof CURRENCIES)[number];
export type AgencyStatus = (typeof AGENCY_STATUSES)[number];
export type SponsorshipStatus = (typeof SPONSORSHIP_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type AgencyLanguage = (typeof AGENCY_LANGUAGES)[number];
export type ReportReason = (typeof REPORT_REASONS)[number];
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Only countries that need a visa, or an online one, have sponsors (PLAN.md section 8.1). */
export const SPONSORED_STATUSES: readonly VisaStatus[] = [
  VisaStatus.VISA_REQUIRED,
  VisaStatus.E_VISA,
  VisaStatus.ETA,
];

export function isFeaturedPosition(position: number): boolean {
  return position === FEATURED_POSITION;
}

/**
 * What an admin checks before verifying an agency, besides its files. Changing any of it needs a
 * new review: otherwise, a verified agency could turn into a different one.
 */
export const REVIEWED_AGENCY_FIELDS = [
  "nameFa",
  "nameEn",
  "websiteUrl",
  "licenseNumber",
  "descriptionFa",
  "descriptionEn",
] as const;
