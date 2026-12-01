import { LOCALES, VisaStatus } from "@iran-pass/shared";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });
const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();
const createdAt = () => timestamptz("created_at").notNull().defaultNow();

export const visaStatusEnum = pgEnum("visa_status", VisaStatus);
export const snapshotStatusEnum = pgEnum("snapshot_status", ["DRAFT", "PUBLISHED", "ARCHIVED"]);
export const agencyStatusEnum = pgEnum("agency_status", [
  "PENDING",
  "VERIFIED",
  "SUSPENDED",
  "REJECTED",
]);
export const sponsorshipStatusEnum = pgEnum("sponsorship_status", [
  "PENDING_PAYMENT",
  "ACTIVE",
  "EXPIRED",
  "CANCELLED",
]);
export const slotTierEnum = pgEnum("slot_tier", ["A", "B", "C"]);
export const paymentStatusEnum = pgEnum("payment_status", [
  "PENDING",
  "PAID",
  "FAILED",
  "REFUNDED",
]);
export const sponsorEventTypeEnum = pgEnum("sponsor_event_type", ["IMPRESSION", "CLICK"]);
export const userRoleEnum = pgEnum("user_role", ["ADMIN", "AGENCY"]);
export const localeEnum = pgEnum("locale", LOCALES);

export const countries = pgTable(
  "countries",
  {
    iso2: char("iso2", { length: 2 }).primaryKey(),
    iso3: char("iso3", { length: 3 }).notNull().unique(),
    /** Zero-padded like the ids in world-atlas. Null when ISO assigns no number (Kosovo). */
    isoNumeric: char("iso_numeric", { length: 3 }).unique(),
    nameFa: text("name_fa").notNull(),
    nameEn: text("name_en").notNull(),
    slug: text("slug").notNull().unique(),
    tier: slotTierEnum("tier").notNull().default("C"),
    maxSponsorSlots: integer("max_sponsor_slots").notNull().default(3),
  },
  (table) => [
    check("countries_iso2_format", sql`${table.iso2} ~ '^[A-Z]{2}$'`),
    check("countries_max_sponsor_slots", sql`${table.maxSponsorSlots} >= 0`),
  ],
);

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRoleEnum("role").notNull(),
  locale: localeEnum("locale").notNull().default("fa"),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the cookie's random token. The token itself is never stored. */
    tokenHash: text("token_hash").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    expiresAt: timestamptz("expires_at").notNull(),
  },
  (table) => [
    index("sessions_user_id_idx").on(table.userId),
    index("sessions_expires_at_idx").on(table.expiresAt),
  ],
);

export const snapshots = pgTable(
  "snapshots",
  {
    id: id(),
    periodJalali: text("period_jalali").notNull(),
    periodGregorian: text("period_gregorian").notNull(),
    status: snapshotStatusEnum("status").notNull().default("DRAFT"),
    createdAt: createdAt(),
    publishedAt: timestamptz("published_at"),
    /** Null when published by the command-line script instead of an admin user. */
    publishedBy: integer("published_by").references(() => users.id),
    summaryFa: text("summary_fa"),
    summaryEn: text("summary_en"),
  },
  (table) => [
    index("snapshots_status_published_at_idx").on(table.status, table.publishedAt),
    check("snapshots_period_jalali_format", sql`${table.periodJalali} ~ '^[0-9]{4}-[0-9]{2}$'`),
    check(
      "snapshots_period_gregorian_format",
      sql`${table.periodGregorian} ~ '^[0-9]{4}-[0-9]{2}$'`,
    ),
    check(
      "snapshots_published_at_required",
      sql`${table.status} <> 'PUBLISHED' OR ${table.publishedAt} IS NOT NULL`,
    ),
  ],
);

export const visaEntries = pgTable(
  "visa_entries",
  {
    id: id(),
    snapshotId: integer("snapshot_id")
      .notNull()
      .references(() => snapshots.id, { onDelete: "cascade" }),
    countryIso2: char("country_iso2", { length: 2 })
      .notNull()
      .references(() => countries.iso2),
    status: visaStatusEnum("status").notNull(),
    maxStayDays: integer("max_stay_days"),
    notesFa: text("notes_fa"),
    notesEn: text("notes_en"),
    sourceUrl: text("source_url"),
    /** Values exactly as the sources gave them, kept for admin review. */
    sourceA: text("source_a"),
    sourceB: text("source_b"),
    hasConflict: boolean("has_conflict").notNull().default(false),
    verifiedAt: timestamptz("verified_at"),
    verifiedBy: integer("verified_by").references(() => users.id),
  },
  (table) => [
    unique("visa_entries_snapshot_country_unique").on(table.snapshotId, table.countryIso2),
    check("visa_entries_max_stay_days", sql`${table.maxStayDays} > 0`),
  ],
);

export const agencies = pgTable("agencies", {
  id: id(),
  nameFa: text("name_fa").notNull(),
  nameEn: text("name_en").notNull(),
  slug: text("slug").notNull().unique(),
  logoUrl: text("logo_url"),
  websiteUrl: text("website_url"),
  phone: text("phone"),
  telegram: text("telegram"),
  instagram: text("instagram"),
  city: text("city"),
  licenseNumber: text("license_number"),
  /** Private: never return this from a public endpoint. */
  licenseDocUrl: text("license_doc_url"),
  descriptionFa: text("description_fa"),
  descriptionEn: text("description_en"),
  languages: text("languages")
    .array()
    .notNull()
    .default(sql`'{}'`),
  status: agencyStatusEnum("status").notNull().default("PENDING"),
  verifiedAt: timestamptz("verified_at"),
  ownerUserId: integer("owner_user_id")
    .notNull()
    .references(() => users.id),
});

export const payments = pgTable(
  "payments",
  {
    id: id(),
    agencyId: integer("agency_id")
      .notNull()
      .references(() => agencies.id),
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    currency: text("currency").notNull(),
    gateway: text("gateway").notNull(),
    gatewayRef: text("gateway_ref"),
    status: paymentStatusEnum("status").notNull().default("PENDING"),
    paidAt: timestamptz("paid_at"),
    rawCallback: jsonb("raw_callback"),
  },
  (table) => [check("payments_amount", sql`${table.amount} >= 0`)],
);

export const sponsorships = pgTable(
  "sponsorships",
  {
    id: id(),
    agencyId: integer("agency_id")
      .notNull()
      .references(() => agencies.id),
    countryIso2: char("country_iso2", { length: 2 })
      .notNull()
      .references(() => countries.iso2),
    /** 1 is the highest slot. */
    position: integer("position").notNull(),
    isFeatured: boolean("is_featured").notNull().default(false),
    startsAt: timestamptz("starts_at").notNull(),
    endsAt: timestamptz("ends_at").notNull(),
    status: sponsorshipStatusEnum("status").notNull().default("PENDING_PAYMENT"),
    priceAmount: bigint("price_amount", { mode: "bigint" }).notNull(),
    currency: text("currency").notNull(),
    paymentId: integer("payment_id").references(() => payments.id),
  },
  (table) => [
    index("sponsorships_country_status_idx").on(table.countryIso2, table.status),
    check("sponsorships_position", sql`${table.position} >= 1`),
    check("sponsorships_dates", sql`${table.endsAt} > ${table.startsAt}`),
    check("sponsorships_price_amount", sql`${table.priceAmount} >= 0`),
  ],
);

export const sponsorEvents = pgTable(
  "sponsor_events",
  {
    id: bigint("id", { mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
    sponsorshipId: integer("sponsorship_id")
      .notNull()
      .references(() => sponsorships.id),
    type: sponsorEventTypeEnum("type").notNull(),
    createdAt: createdAt(),
    countryIso2: char("country_iso2", { length: 2 })
      .notNull()
      .references(() => countries.iso2),
    /** Daily salted hash used only to drop duplicates. Never store a raw IP address. */
    dedupeHash: text("dedupe_hash").notNull(),
  },
  (table) => [
    index("sponsor_events_sponsorship_created_at_idx").on(table.sponsorshipId, table.createdAt),
  ],
);
