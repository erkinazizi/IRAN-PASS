import {
  AGENCY_STATUSES,
  CURRENCIES,
  LOCALES,
  PAYMENT_STATUSES,
  REPORT_REASONS,
  SLOT_TIERS,
  SPONSORSHIP_STATUSES,
  VisaStatus,
} from "@iran-pass/shared";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });
const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();
const createdAt = () => timestamptz("created_at").notNull().defaultNow();

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const visaStatusEnum = pgEnum("visa_status", VisaStatus);
export const snapshotStatusEnum = pgEnum("snapshot_status", ["DRAFT", "PUBLISHED", "ARCHIVED"]);
export const agencyStatusEnum = pgEnum("agency_status", AGENCY_STATUSES);
export const sponsorshipStatusEnum = pgEnum("sponsorship_status", SPONSORSHIP_STATUSES);
export const slotTierEnum = pgEnum("slot_tier", SLOT_TIERS);
export const paymentStatusEnum = pgEnum("payment_status", PAYMENT_STATUSES);
export const sponsorEventTypeEnum = pgEnum("sponsor_event_type", ["IMPRESSION", "CLICK"]);
export const currencyEnum = pgEnum("currency", CURRENCIES);
export const fileKindEnum = pgEnum("file_kind", ["LOGO", "LICENSE", "RECEIPT"]);
export const reportReasonEnum = pgEnum("report_reason", REPORT_REASONS);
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
  /** /api/files/:id. Public only while the agency is verified and this is its logo. */
  logoUrl: text("logo_url"),
  websiteUrl: text("website_url"),
  phone: text("phone"),
  telegram: text("telegram"),
  instagram: text("instagram"),
  city: text("city"),
  licenseNumber: text("license_number"),
  /** /api/files/:id. Private: never return this from a public endpoint. */
  licenseDocUrl: text("license_doc_url"),
  descriptionFa: text("description_fa"),
  descriptionEn: text("description_en"),
  languages: text("languages")
    .array()
    .notNull()
    .default(sql`'{}'`),
  status: agencyStatusEnum("status").notNull().default("PENDING"),
  verifiedAt: timestamptz("verified_at"),
  /** Goes up whenever something that an admin has to check changes. */
  revision: integer("revision").notNull().default(1),
  ownerUserId: integer("owner_user_id")
    .notNull()
    .unique()
    .references(() => users.id),
});

/**
 * Uploaded files. They are small and few, and keeping them here means that backups and
 * transactions include them.
 */
export const files = pgTable("files", {
  /** Random, so that it cannot be guessed. Access is still always checked. */
  id: uuid("id").primaryKey().defaultRandom(),
  agencyId: integer("agency_id")
    .notNull()
    .references(() => agencies.id, { onDelete: "cascade" }),
  kind: fileKindEnum("kind").notNull(),
  /** Detected from the content, never taken from the upload request. */
  contentType: text("content_type").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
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
    createdAt: createdAt(),
    /** An order with no receipt by then is cancelled. */
    dueAt: timestamptz("due_at").notNull(),
    receiptFileId: uuid("receipt_file_id").references(() => files.id),
    /** The admin who decided on a manual payment. */
    decidedBy: integer("decided_by").references(() => users.id),
  },
  (table) => [
    index("payments_agency_id_idx").on(table.agencyId),
    index("payments_status_due_at_idx").on(table.status, table.dueAt),
    check("payments_amount", sql`${table.amount} >= 0`),
  ],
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
    /** What was bought. The dates below are only estimates until the order is paid. */
    months: integer("months").notNull(),
    startsAt: timestamptz("starts_at").notNull(),
    endsAt: timestamptz("ends_at").notNull(),
    status: sponsorshipStatusEnum("status").notNull().default("PENDING_PAYMENT"),
    priceAmount: bigint("price_amount", { mode: "bigint" }).notNull(),
    currency: text("currency").notNull(),
    paymentId: integer("payment_id").references(() => payments.id),
    /** Set before sending the renewal reminder, so that it is never sent twice. */
    reminderSentAt: timestamptz("reminder_sent_at"),
  },
  (table) => [
    index("sponsorships_country_status_idx").on(table.countryIso2, table.status),
    index("sponsorships_agency_id_idx").on(table.agencyId),
    index("sponsorships_payment_id_idx").on(table.paymentId),
    index("sponsorships_status_ends_at_idx").on(table.status, table.endsAt),
    check("sponsorships_months", sql`${table.months} >= 1`),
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
    // The salt changes every day, so this allows one event for each visitor and day.
    unique("sponsor_events_dedupe_unique").on(table.sponsorshipId, table.type, table.dedupeHash),
  ],
);

/**
 * The salt for dedupe hashes. Older salts are deleted, and after that nobody can check whether a
 * hash belongs to an IP address.
 */
export const dailySalts = pgTable("daily_salts", {
  /** In Tehran. */
  day: date("day").primaryKey(),
  salt: text("salt").notNull(),
});

/** Prices are set in the admin panel. A slot without a price cannot be bought. */
export const sponsorshipPrices = pgTable(
  "sponsorship_prices",
  {
    tier: slotTierEnum("tier").notNull(),
    isFeatured: boolean("is_featured").notNull(),
    months: integer("months").notNull(),
    currency: currencyEnum("currency").notNull(),
    /** In whole units of the currency. */
    amount: bigint("amount", { mode: "bigint" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tier, table.isFeatured, table.months, table.currency] }),
    check("sponsorship_prices_months", sql`${table.months} >= 1`),
    check("sponsorship_prices_amount", sql`${table.amount} > 0`),
  ],
);

/** How to pay by hand. A currency without instructions cannot be used. */
export const paymentInstructions = pgTable("payment_instructions", {
  currency: currencyEnum("currency").primaryKey(),
  textFa: text("text_fa").notNull(),
  textEn: text("text_en").notNull(),
});

/** Visitors' reports about agencies. */
export const agencyReports = pgTable(
  "agency_reports",
  {
    id: id(),
    agencyId: integer("agency_id")
      .notNull()
      .references(() => agencies.id),
    reason: reportReasonEnum("reason").notNull(),
    details: text("details"),
    createdAt: createdAt(),
    /** As in sponsor_events: one report about an agency for each visitor and day. */
    dedupeHash: text("dedupe_hash").notNull(),
    resolvedAt: timestamptz("resolved_at"),
    resolvedBy: integer("resolved_by").references(() => users.id),
  },
  (table) => [unique("agency_reports_dedupe_unique").on(table.agencyId, table.dedupeHash)],
);
