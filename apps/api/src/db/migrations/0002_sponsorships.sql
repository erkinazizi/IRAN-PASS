CREATE TYPE "public"."currency" AS ENUM('IRR', 'USDT');--> statement-breakpoint
CREATE TYPE "public"."file_kind" AS ENUM('LOGO', 'LICENSE', 'RECEIPT');--> statement-breakpoint
CREATE TYPE "public"."report_reason" AS ENUM('fraud', 'false-information', 'broken-link', 'other');--> statement-breakpoint
CREATE TABLE "agency_reports" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "agency_reports_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"agency_id" integer NOT NULL,
	"reason" "report_reason" NOT NULL,
	"details" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dedupe_hash" text NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" integer,
	CONSTRAINT "agency_reports_dedupe_unique" UNIQUE("agency_id","dedupe_hash")
);
--> statement-breakpoint
CREATE TABLE "daily_salts" (
	"day" date PRIMARY KEY NOT NULL,
	"salt" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agency_id" integer NOT NULL,
	"kind" "file_kind" NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_instructions" (
	"currency" "currency" PRIMARY KEY NOT NULL,
	"text_fa" text NOT NULL,
	"text_en" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sponsorship_prices" (
	"tier" "slot_tier" NOT NULL,
	"is_featured" boolean NOT NULL,
	"months" integer NOT NULL,
	"currency" "currency" NOT NULL,
	"amount" bigint NOT NULL,
	CONSTRAINT "sponsorship_prices_tier_is_featured_months_currency_pk" PRIMARY KEY("tier","is_featured","months","currency"),
	CONSTRAINT "sponsorship_prices_months" CHECK ("sponsorship_prices"."months" >= 1),
	CONSTRAINT "sponsorship_prices_amount" CHECK ("sponsorship_prices"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "agencies" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "due_at" timestamp with time zone NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "receipt_file_id" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "decided_by" integer;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN "months" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD COLUMN "reminder_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "agency_reports" ADD CONSTRAINT "agency_reports_agency_id_agencies_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."agencies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agency_reports" ADD CONSTRAINT "agency_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_agency_id_agencies_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."agencies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_receipt_file_id_files_id_fk" FOREIGN KEY ("receipt_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payments_agency_id_idx" ON "payments" USING btree ("agency_id");--> statement-breakpoint
CREATE INDEX "payments_status_due_at_idx" ON "payments" USING btree ("status","due_at");--> statement-breakpoint
CREATE INDEX "sponsorships_agency_id_idx" ON "sponsorships" USING btree ("agency_id");--> statement-breakpoint
CREATE INDEX "sponsorships_payment_id_idx" ON "sponsorships" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "sponsorships_status_ends_at_idx" ON "sponsorships" USING btree ("status","ends_at");--> statement-breakpoint
ALTER TABLE "agencies" ADD CONSTRAINT "agencies_owner_user_id_unique" UNIQUE("owner_user_id");--> statement-breakpoint
ALTER TABLE "sponsor_events" ADD CONSTRAINT "sponsor_events_dedupe_unique" UNIQUE("sponsorship_id","type","dedupe_hash");--> statement-breakpoint
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_months" CHECK ("sponsorships"."months" >= 1);--> statement-breakpoint
-- The price tiers from PLAN.md section 8.1, for countries that are already in the database. New
-- databases get the same ones from the seed. Admins can change them later.
UPDATE "countries" SET "tier" = 'A' WHERE "tier" = 'C' AND "iso2" IN ('AT', 'BE', 'BG', 'HR', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IT', 'LV', 'LI', 'LT', 'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'CH', 'CA', 'GB', 'US', 'AU', 'JP');--> statement-breakpoint
UPDATE "countries" SET "tier" = 'B' WHERE "tier" = 'C' AND "iso2" IN ('TR', 'AE', 'CN', 'KR', 'RU');
