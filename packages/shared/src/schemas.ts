// Zod is used only in the *schemas.ts modules, so that browser code importing plain constants
// from the package can tree-shake it away.
import { z } from "zod";

import { DEFAULT_LOCALE, LOCALES } from "./locale";
import { AGENCY_LANGUAGES } from "./sponsorship";
import { VisaStatus } from "./visa-status";

export const localeSchema = z.enum(LOCALES);
export const visaStatusSchema = z.enum(VisaStatus);

export const iso2Schema = z.string().regex(/^[A-Z]{2}$/, "Expected an ISO 3166-1 alpha-2 code");

/** "2026-12" (Gregorian) or "1405-09" (Jalali) */
export const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected YYYY-MM");

/**
 * A changes page: a period, plus "-2", "-3", ... if more than one snapshot was published in it.
 * Each snapshot has one page per language, so the two languages always match one to one.
 */
export const changesSlugSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])(-([2-9]|[1-9]\d+))?$/, "Expected YYYY-MM or YYYY-MM-N");

export const changesParamsSchema = z.object({ period: changesSlugSchema });

// Public API: requests

export const langQuerySchema = z.object({ lang: localeSchema.default(DEFAULT_LOCALE) });

export const visaCountryParamsSchema = z.object({
  iso2: z.string().toUpperCase().pipe(iso2Schema),
});

// Public API: responses. Text fields are in the requested language; a missing translation is
// null and never replaced by the other language.

export const snapshotInfoSchema = z.object({
  periodJalali: periodSchema,
  periodGregorian: periodSchema,
  publishedAt: z.iso.datetime(),
});

export const visaCountrySchema = z.object({
  iso2: iso2Schema,
  iso3: z.string().regex(/^[A-Z]{3}$/),
  /** Zero-padded, matching world-atlas ids. Null for Kosovo, which has no ISO number. */
  isoNumeric: z
    .string()
    .regex(/^\d{3}$/)
    .nullable(),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: z.string().min(1),
  status: visaStatusSchema,
  maxStayDays: z.int().positive().nullable(),
  notes: z.string().min(1).nullable(),
});

export const visaCurrentResponseSchema = z.object({
  lang: localeSchema,
  snapshot: snapshotInfoSchema,
  countries: z.array(visaCountrySchema),
});

/** A visa agency that paid for its place. Always show it with the "Sponsored" label. */
export const sponsorSchema = z.object({
  /** The sponsorship's id. The only link to the agency's website is /go/:id. */
  id: z.int().positive(),
  name: z.string().min(1),
  /** A path on the API. */
  logoUrl: z.string().nullable(),
  description: z.string().min(1).nullable(),
  languages: z.array(z.enum(AGENCY_LANGUAGES)),
  isFeatured: z.boolean(),
});

export const visaCountryResponseSchema = z.object({
  lang: localeSchema,
  snapshot: snapshotInfoSchema,
  country: visaCountrySchema.extend({
    sourceUrl: z.url({ protocol: /^https?$/ }).nullable(),
    verifiedAt: z.iso.datetime().nullable(),
    /** In display order. Countries that do not need a visa never have any. */
    sponsors: z.array(sponsorSchema),
  }),
});

export const statsResponseSchema = z.object({
  lang: localeSchema,
  snapshot: snapshotInfoSchema,
  total: z.int().nonnegative(),
  counts: z.record(visaStatusSchema, z.int().nonnegative()),
});

/** One published snapshot in which a country's status or maximum stay was new. */
export const visaHistoryItemSchema = snapshotInfoSchema.extend({
  status: visaStatusSchema,
  maxStayDays: z.int().positive().nullable(),
});

const visaStateSchema = z.object({
  status: visaStatusSchema,
  maxStayDays: z.int().positive().nullable(),
});

const changesInfoSchema = z.object({
  /** In the requested language's calendar. */
  slug: changesSlugSchema,
  publishedAt: z.iso.datetime(),
  changeCount: z.int().nonnegative(),
});

export const changesListResponseSchema = z.object({
  lang: localeSchema,
  /** Newest first. */
  changes: z.array(changesInfoSchema),
});

export const changesResponseSchema = changesInfoSchema.extend({
  lang: localeSchema,
  summary: z.string().min(1).nullable(),
  items: z.array(
    z.object({
      iso2: iso2Schema,
      slug: z.string(),
      name: z.string().min(1),
      /** Null if the country is new. */
      before: visaStateSchema.nullable(),
      /** Null if the country was removed. */
      after: visaStateSchema.nullable(),
    }),
  ),
});

/** One changes page in both languages, for website builds. */
export const visaExportChangesSchema = z.object({
  slugFa: changesSlugSchema,
  slugEn: changesSlugSchema,
  publishedAt: z.iso.datetime(),
  summaryFa: z.string().min(1).nullable(),
  summaryEn: z.string().min(1).nullable(),
  items: z.array(
    z.object({
      iso2: iso2Schema,
      slug: z.string(),
      nameFa: z.string().min(1),
      nameEn: z.string().min(1),
      before: visaStateSchema.nullable(),
      after: visaStateSchema.nullable(),
    }),
  ),
});

const visaNameSchema = z.string().min(1);
const visaNotesSchema = z.string().min(1).nullable();

/**
 * Everything the website needs to prerender its pages, in both languages, in one response. Unlike
 * the endpoints for visitors it has no `lang`, so each field says which language it is in.
 */
export const visaExportResponseSchema = z.object({
  snapshot: snapshotInfoSchema,
  countries: z.array(
    visaCountrySchema.omit({ name: true, notes: true }).extend({
      nameFa: visaNameSchema,
      nameEn: visaNameSchema,
      notesFa: visaNotesSchema,
      notesEn: visaNotesSchema,
      sourceUrl: z.url({ protocol: /^https?$/ }).nullable(),
      verifiedAt: z.iso.datetime().nullable(),
      /** Oldest first. Only published snapshots count, and only those that changed something. */
      history: z.array(visaHistoryItemSchema),
    }),
  ),
  /** Every published snapshot except the first, which changed nothing. Newest first. */
  changes: z.array(visaExportChangesSchema),
});

export type SnapshotInfo = z.infer<typeof snapshotInfoSchema>;
export type VisaCountry = z.infer<typeof visaCountrySchema>;
export type VisaCurrentResponse = z.infer<typeof visaCurrentResponseSchema>;
export type Sponsor = z.infer<typeof sponsorSchema>;
export type VisaCountryResponse = z.infer<typeof visaCountryResponseSchema>;
export type VisaHistoryItem = z.infer<typeof visaHistoryItemSchema>;
export type VisaExportResponse = z.infer<typeof visaExportResponseSchema>;
export type VisaExportCountry = VisaExportResponse["countries"][number];
export type VisaState = z.infer<typeof visaStateSchema>;
export type VisaExportChanges = z.infer<typeof visaExportChangesSchema>;
export type ChangesListResponse = z.infer<typeof changesListResponseSchema>;
export type ChangesResponse = z.infer<typeof changesResponseSchema>;
export type StatsResponse = z.infer<typeof statsResponseSchema>;
