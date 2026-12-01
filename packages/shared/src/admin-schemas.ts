import { z } from "zod";

import { iso2Schema, periodSchema, visaStatusSchema } from "./schemas";

/** An unverified entry, or one checked longer ago than this, needs a fresh look. */
export const VERIFICATION_MAX_AGE_DAYS = 60;

const snapshotStatusSchema = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]);
const httpUrlSchema = z.url({ protocol: /^https?$/ }).max(2000);
/** Empty text means there is none. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((text) => text || null)
    .nullable();

// Requests

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const passwordSchema = z.string().min(12).max(200);

export const loginRequestSchema = z.object({
  email: emailSchema,
  // Not the rules for new passwords: a wrong password is never an invalid request.
  password: z.string().min(1).max(200),
});

export const idParamsSchema = z.object({
  id: z.coerce
    .number()
    .int()
    .positive()
    .max(2 ** 31 - 1),
});

export const updateSnapshotRequestSchema = z.object({
  summaryFa: optionalText(5000),
  summaryEn: optionalText(5000),
});

export const updateEntryRequestSchema = z
  .object({
    status: visaStatusSchema,
    maxStayDays: z.int().min(1).max(3660).nullable(),
    notesFa: optionalText(5000),
    notesEn: optionalText(5000),
    sourceUrl: httpUrlSchema.nullable(),
    /** The admin has just checked these exact values against the official source. */
    verified: z.boolean(),
  })
  .refine(({ verified, sourceUrl }) => !verified || sourceUrl !== null, {
    path: ["sourceUrl"],
    error: "A verified entry needs an official source",
  });

// Responses

export const adminUserSchema = z.object({ id: z.int(), email: z.string() });

export const adminSnapshotSchema = z.object({
  id: z.int(),
  periodJalali: periodSchema,
  periodGregorian: periodSchema,
  status: snapshotStatusSchema,
  createdAt: z.iso.datetime(),
  /** Null for drafts, including discarded ones. */
  publishedAt: z.iso.datetime().nullable(),
});

const visaStateSchema = z.object({
  status: visaStatusSchema,
  maxStayDays: z.int().positive().nullable(),
});

export const adminEntrySchema = visaStateSchema.extend({
  id: z.int(),
  iso2: iso2Schema,
  nameFa: z.string(),
  nameEn: z.string(),
  notesFa: z.string().nullable(),
  notesEn: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  sourceA: z.string().nullable(),
  sourceB: z.string().nullable(),
  hasConflict: z.boolean(),
  verifiedAt: z.iso.datetime().nullable(),
  /** The entry that was published before this snapshot. Null if there was none. */
  before: visaStateSchema
    .extend({ notesFa: z.string().nullable(), notesEn: z.string().nullable() })
    .nullable(),
  /** Its status or maximum stay is different from before, or the country is new. */
  isChanged: z.boolean(),
  /** Changed or disputed, and not yet checked. It blocks publishing. */
  needsReview: z.boolean(),
});

export const adminSnapshotDetailSchema = z.object({
  snapshot: adminSnapshotSchema.extend({
    summaryFa: z.string().nullable(),
    summaryEn: z.string().nullable(),
  }),
  /** The published snapshot this one is compared with. Null if it is the first. */
  base: adminSnapshotSchema.nullable(),
  /** Something was published after this draft was made, so publishing it would undo that. */
  isOutdated: z.boolean(),
  entries: z.array(adminEntrySchema),
  /** Countries that were published before but are not in this snapshot. They block publishing. */
  removed: z.array(z.object({ iso2: iso2Schema, nameFa: z.string(), nameEn: z.string() })),
});

export const rebuildStatusSchema = z.enum(["triggered", "failed", "not-configured"]);

export const publishResponseSchema = z.object({
  publishedAt: z.iso.datetime(),
  rebuild: rebuildStatusSchema,
});

export type AdminUser = z.infer<typeof adminUserSchema>;
export type AdminSnapshot = z.infer<typeof adminSnapshotSchema>;
export type AdminEntry = z.infer<typeof adminEntrySchema>;
export type AdminSnapshotDetail = z.infer<typeof adminSnapshotDetailSchema>;
export type UpdateEntryRequest = z.input<typeof updateEntryRequestSchema>;
export type UpdateSnapshotRequest = z.input<typeof updateSnapshotRequestSchema>;
export type RebuildStatus = z.infer<typeof rebuildStatusSchema>;
export type PublishResponse = z.infer<typeof publishResponseSchema>;
