CREATE TYPE "public"."agency_status" AS ENUM('PENDING', 'VERIFIED', 'SUSPENDED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."locale" AS ENUM('fa', 'en');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('PENDING', 'PAID', 'FAILED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."slot_tier" AS ENUM('A', 'B', 'C');--> statement-breakpoint
CREATE TYPE "public"."snapshot_status" AS ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."sponsor_event_type" AS ENUM('IMPRESSION', 'CLICK');--> statement-breakpoint
CREATE TYPE "public"."sponsorship_status" AS ENUM('PENDING_PAYMENT', 'ACTIVE', 'EXPIRED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('ADMIN', 'AGENCY');--> statement-breakpoint
CREATE TYPE "public"."visa_status" AS ENUM('VISA_FREE', 'VISA_ON_ARRIVAL', 'E_VISA', 'ETA', 'VISA_REQUIRED', 'NO_ADMISSION', 'UNKNOWN');--> statement-breakpoint
CREATE TABLE "agencies" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "agencies_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name_fa" text NOT NULL,
	"name_en" text NOT NULL,
	"slug" text NOT NULL,
	"logo_url" text,
	"website_url" text,
	"phone" text,
	"telegram" text,
	"instagram" text,
	"city" text,
	"license_number" text,
	"license_doc_url" text,
	"description_fa" text,
	"description_en" text,
	"languages" text[] DEFAULT '{}' NOT NULL,
	"status" "agency_status" DEFAULT 'PENDING' NOT NULL,
	"verified_at" timestamp with time zone,
	"owner_user_id" integer NOT NULL,
	CONSTRAINT "agencies_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "countries" (
	"iso2" char(2) PRIMARY KEY NOT NULL,
	"iso3" char(3) NOT NULL,
	"iso_numeric" char(3),
	"name_fa" text NOT NULL,
	"name_en" text NOT NULL,
	"slug" text NOT NULL,
	"tier" "slot_tier" DEFAULT 'C' NOT NULL,
	"max_sponsor_slots" integer DEFAULT 3 NOT NULL,
	CONSTRAINT "countries_iso3_unique" UNIQUE("iso3"),
	CONSTRAINT "countries_iso_numeric_unique" UNIQUE("iso_numeric"),
	CONSTRAINT "countries_slug_unique" UNIQUE("slug"),
	CONSTRAINT "countries_iso2_format" CHECK ("countries"."iso2" ~ '^[A-Z]{2}$'),
	CONSTRAINT "countries_max_sponsor_slots" CHECK ("countries"."max_sponsor_slots" >= 0)
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "payments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"agency_id" integer NOT NULL,
	"amount" bigint NOT NULL,
	"currency" text NOT NULL,
	"gateway" text NOT NULL,
	"gateway_ref" text,
	"status" "payment_status" DEFAULT 'PENDING' NOT NULL,
	"paid_at" timestamp with time zone,
	"raw_callback" jsonb,
	CONSTRAINT "payments_amount" CHECK ("payments"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "snapshots" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "snapshots_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"period_jalali" text NOT NULL,
	"period_gregorian" text NOT NULL,
	"status" "snapshot_status" DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"published_by" integer,
	"summary_fa" text,
	"summary_en" text,
	CONSTRAINT "snapshots_period_jalali_format" CHECK ("snapshots"."period_jalali" ~ '^[0-9]{4}-[0-9]{2}$'),
	CONSTRAINT "snapshots_period_gregorian_format" CHECK ("snapshots"."period_gregorian" ~ '^[0-9]{4}-[0-9]{2}$'),
	CONSTRAINT "snapshots_published_at_required" CHECK ("snapshots"."status" <> 'PUBLISHED' OR "snapshots"."published_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "sponsor_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sponsor_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"sponsorship_id" integer NOT NULL,
	"type" "sponsor_event_type" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"country_iso2" char(2) NOT NULL,
	"dedupe_hash" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sponsorships" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sponsorships_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"agency_id" integer NOT NULL,
	"country_iso2" char(2) NOT NULL,
	"position" integer NOT NULL,
	"is_featured" boolean DEFAULT false NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" "sponsorship_status" DEFAULT 'PENDING_PAYMENT' NOT NULL,
	"price_amount" bigint NOT NULL,
	"currency" text NOT NULL,
	"payment_id" integer,
	CONSTRAINT "sponsorships_position" CHECK ("sponsorships"."position" >= 1),
	CONSTRAINT "sponsorships_dates" CHECK ("sponsorships"."ends_at" > "sponsorships"."starts_at"),
	CONSTRAINT "sponsorships_price_amount" CHECK ("sponsorships"."price_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "users_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "user_role" NOT NULL,
	"locale" "locale" DEFAULT 'fa' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "visa_entries" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "visa_entries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"snapshot_id" integer NOT NULL,
	"country_iso2" char(2) NOT NULL,
	"status" "visa_status" NOT NULL,
	"max_stay_days" integer,
	"notes_fa" text,
	"notes_en" text,
	"source_url" text,
	"source_a" text,
	"source_b" text,
	"has_conflict" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone,
	"verified_by" integer,
	CONSTRAINT "visa_entries_snapshot_country_unique" UNIQUE("snapshot_id","country_iso2"),
	CONSTRAINT "visa_entries_max_stay_days" CHECK ("visa_entries"."max_stay_days" > 0)
);
--> statement-breakpoint
ALTER TABLE "agencies" ADD CONSTRAINT "agencies_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_agency_id_agencies_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."agencies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshots" ADD CONSTRAINT "snapshots_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsor_events" ADD CONSTRAINT "sponsor_events_sponsorship_id_sponsorships_id_fk" FOREIGN KEY ("sponsorship_id") REFERENCES "public"."sponsorships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsor_events" ADD CONSTRAINT "sponsor_events_country_iso2_countries_iso2_fk" FOREIGN KEY ("country_iso2") REFERENCES "public"."countries"("iso2") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_agency_id_agencies_id_fk" FOREIGN KEY ("agency_id") REFERENCES "public"."agencies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_country_iso2_countries_iso2_fk" FOREIGN KEY ("country_iso2") REFERENCES "public"."countries"("iso2") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visa_entries" ADD CONSTRAINT "visa_entries_snapshot_id_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visa_entries" ADD CONSTRAINT "visa_entries_country_iso2_countries_iso2_fk" FOREIGN KEY ("country_iso2") REFERENCES "public"."countries"("iso2") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visa_entries" ADD CONSTRAINT "visa_entries_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "snapshots_status_published_at_idx" ON "snapshots" USING btree ("status","published_at");--> statement-breakpoint
CREATE INDEX "sponsor_events_sponsorship_created_at_idx" ON "sponsor_events" USING btree ("sponsorship_id","created_at");--> statement-breakpoint
CREATE INDEX "sponsorships_country_status_idx" ON "sponsorships" USING btree ("country_iso2","status");