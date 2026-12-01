// Zod lives only in this module so that browser code importing plain constants from the
// package can tree-shake it away.
import { z } from "zod";

import { DEFAULT_LOCALE, LOCALES } from "./locale";
import { VisaStatus } from "./visa-status";

export const localeSchema = z.enum(LOCALES);
export const visaStatusSchema = z.enum(VisaStatus);

export const iso2Schema = z.string().regex(/^[A-Z]{2}$/, "Expected an ISO 3166-1 alpha-2 code");

/** "2026-12" (Gregorian) or "1405-09" (Jalali) */
export const periodSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected YYYY-MM");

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

export const visaCountryResponseSchema = z.object({
  lang: localeSchema,
  snapshot: snapshotInfoSchema,
  country: visaCountrySchema.extend({
    sourceUrl: z.url({ protocol: /^https?$/ }).nullable(),
    verifiedAt: z.iso.datetime().nullable(),
  }),
});

export const statsResponseSchema = z.object({
  lang: localeSchema,
  snapshot: snapshotInfoSchema,
  total: z.int().nonnegative(),
  counts: z.record(visaStatusSchema, z.int().nonnegative()),
});

export type SnapshotInfo = z.infer<typeof snapshotInfoSchema>;
export type VisaCountry = z.infer<typeof visaCountrySchema>;
export type VisaCurrentResponse = z.infer<typeof visaCurrentResponseSchema>;
export type VisaCountryResponse = z.infer<typeof visaCountryResponseSchema>;
export type StatsResponse = z.infer<typeof statsResponseSchema>;
