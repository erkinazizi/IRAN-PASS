import type {
  AdminEntry,
  AdminSnapshot,
  AdminSnapshotDetail,
  updateEntryRequestSchema,
  updateSnapshotRequestSchema,
} from "@iran-pass/shared";
import { and, asc, desc, eq, isNotNull, lt, ne, sql } from "drizzle-orm";
import type { z } from "zod";

import type { Database } from "../db/client";
import { countries, snapshots, visaEntries } from "../db/schema";
import { type DatabaseOrTransaction, findLatestPublishedSnapshot } from "./snapshots";

type SnapshotRow = typeof snapshots.$inferSelect;
type EntryRow = typeof visaEntries.$inferSelect;

/** Something an admin can fix. The code tells the admin pages which message to show. */
export class AdminError extends Error {
  readonly statusCode: 404 | 409;

  constructor(
    readonly code:
      "NOT_FOUND" | "NOT_A_DRAFT" | "OUTDATED" | "NEEDS_REVIEW" | "COUNTRIES_REMOVED" | "EMPTY",
  ) {
    super(code);
    this.statusCode = code === "NOT_FOUND" ? 404 : 409;
  }
}

const toAdminSnapshot = (row: SnapshotRow): AdminSnapshot => ({
  id: row.id,
  periodJalali: row.periodJalali,
  periodGregorian: row.periodGregorian,
  status: row.status,
  createdAt: row.createdAt.toISOString(),
  publishedAt: row.publishedAt?.toISOString() ?? null,
});

export async function listSnapshots(db: Database): Promise<AdminSnapshot[]> {
  const rows = await db
    .select()
    .from(snapshots)
    .orderBy(desc(snapshots.createdAt), desc(snapshots.id));
  return rows.map(toAdminSnapshot);
}

/** Drafts are compared with what is live, and published snapshots with the one before them. */
async function findBase(db: DatabaseOrTransaction, snapshot: SnapshotRow) {
  if (!snapshot.publishedAt) return findLatestPublishedSnapshot(db);
  const [base] = await db
    .select()
    .from(snapshots)
    .where(
      and(
        ne(snapshots.status, "DRAFT"),
        isNotNull(snapshots.publishedAt),
        lt(snapshots.publishedAt, snapshot.publishedAt),
      ),
    )
    .orderBy(desc(snapshots.publishedAt), desc(snapshots.id))
    .limit(1);
  return base;
}

function toAdminEntry(
  entry: EntryRow,
  country: typeof countries.$inferSelect,
  before: EntryRow | undefined,
  hasBase: boolean,
): AdminEntry {
  const isChanged =
    hasBase && (before?.status !== entry.status || before.maxStayDays !== entry.maxStayDays);
  const isChecked = entry.verifiedAt !== null && entry.sourceUrl !== null;
  return {
    id: entry.id,
    iso2: country.iso2,
    nameFa: country.nameFa,
    nameEn: country.nameEn,
    status: entry.status,
    maxStayDays: entry.maxStayDays,
    notesFa: entry.notesFa,
    notesEn: entry.notesEn,
    sourceUrl: entry.sourceUrl,
    sourceA: entry.sourceA,
    sourceB: entry.sourceB,
    hasConflict: entry.hasConflict,
    verifiedAt: entry.verifiedAt?.toISOString() ?? null,
    before: before
      ? {
          status: before.status,
          maxStayDays: before.maxStayDays,
          notesFa: before.notesFa,
          notesEn: before.notesEn,
        }
      : null,
    isChanged,
    // Every change and every disagreement needs an official source (PLAN.md section 4.2).
    needsReview: (isChanged || entry.hasConflict) && !isChecked,
  };
}

async function loadDetail(
  db: DatabaseOrTransaction,
  snapshot: SnapshotRow,
): Promise<AdminSnapshotDetail> {
  const base = await findBase(db, snapshot);
  const rows = await db
    .select({ entry: visaEntries, country: countries })
    .from(visaEntries)
    .innerJoin(countries, eq(countries.iso2, visaEntries.countryIso2))
    .where(eq(visaEntries.snapshotId, snapshot.id))
    .orderBy(asc(countries.iso2));
  const baseRows = base
    ? await db
        .select({ entry: visaEntries, country: countries })
        .from(visaEntries)
        .innerJoin(countries, eq(countries.iso2, visaEntries.countryIso2))
        .where(eq(visaEntries.snapshotId, base.id))
        .orderBy(asc(countries.iso2))
    : [];

  const baseEntries = new Map(baseRows.map(({ entry }) => [entry.countryIso2, entry]));
  const included = new Set(rows.map(({ country }) => country.iso2));
  return {
    snapshot: {
      ...toAdminSnapshot(snapshot),
      summaryFa: snapshot.summaryFa,
      summaryEn: snapshot.summaryEn,
    },
    base: base ? toAdminSnapshot(base) : null,
    isOutdated:
      snapshot.status === "DRAFT" &&
      base?.publishedAt != null &&
      base.publishedAt > snapshot.createdAt,
    entries: rows.map(({ entry, country }) =>
      toAdminEntry(entry, country, baseEntries.get(country.iso2), base !== undefined),
    ),
    removed: baseRows
      .filter(({ country }) => !included.has(country.iso2))
      .map(({ country: { iso2, nameFa, nameEn } }) => ({ iso2, nameFa, nameEn })),
  };
}

export async function getSnapshotDetail(db: Database, id: number): Promise<AdminSnapshotDetail> {
  return db.transaction(
    async (tx) => {
      const [snapshot] = await tx.select().from(snapshots).where(eq(snapshots.id, id));
      if (!snapshot) throw new AdminError("NOT_FOUND");
      return loadDetail(tx, snapshot);
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/**
 * Every edit, discard and publish locks the draft first. An edit can therefore never land between
 * the publishing checks and the publishing itself.
 */
async function lockDraft(tx: DatabaseOrTransaction, id: number): Promise<SnapshotRow> {
  const [snapshot] = await tx.select().from(snapshots).where(eq(snapshots.id, id)).for("update");
  if (!snapshot) throw new AdminError("NOT_FOUND");
  if (snapshot.status !== "DRAFT") throw new AdminError("NOT_A_DRAFT");
  return snapshot;
}

export async function updateSnapshot(
  db: Database,
  id: number,
  values: z.output<typeof updateSnapshotRequestSchema>,
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockDraft(tx, id);
    await tx.update(snapshots).set(values).where(eq(snapshots.id, id));
  });
}

/** Saves an entry. It counts as verified only if the admin confirms that with this same edit. */
export async function updateEntry(
  db: Database,
  id: number,
  { verified, ...values }: z.output<typeof updateEntryRequestSchema>,
  adminId: number,
  now = new Date(),
): Promise<void> {
  await db.transaction(async (tx) => {
    const [entry] = await tx
      .select({ snapshotId: visaEntries.snapshotId })
      .from(visaEntries)
      .where(eq(visaEntries.id, id));
    if (!entry) throw new AdminError("NOT_FOUND");
    await lockDraft(tx, entry.snapshotId);
    await tx
      .update(visaEntries)
      .set({
        ...values,
        verifiedAt: verified ? now : null,
        verifiedBy: verified ? adminId : null,
      })
      .where(eq(visaEntries.id, id));
  });
}

/** Keeps the draft as a record. It is never public, because it has no publishing date. */
export async function discardSnapshot(db: Database, id: number): Promise<void> {
  await db.transaction(async (tx) => {
    await lockDraft(tx, id);
    await tx.update(snapshots).set({ status: "ARCHIVED" }).where(eq(snapshots.id, id));
  });
}

/** Makes a fully reviewed draft live and archives the snapshot it replaces. */
export async function publishSnapshot(
  db: Database,
  id: number,
  adminId: number,
  now = new Date(),
): Promise<Date> {
  return db.transaction(async (tx) => {
    // Two drafts published at the same time must not both pass the "outdated" check. This lock
    // comes before any row lock, so it cannot deadlock with an edit.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('iran-pass-publish'))`);
    const snapshot = await lockDraft(tx, id);

    const { entries, removed, isOutdated } = await loadDetail(tx, snapshot);
    if (isOutdated) throw new AdminError("OUTDATED");
    if (entries.length === 0) throw new AdminError("EMPTY");
    if (removed.length > 0) throw new AdminError("COUNTRIES_REMOVED");
    if (entries.some(({ needsReview }) => needsReview)) throw new AdminError("NEEDS_REVIEW");

    await tx.update(snapshots).set({ status: "ARCHIVED" }).where(eq(snapshots.status, "PUBLISHED"));
    await tx
      .update(snapshots)
      .set({ status: "PUBLISHED", publishedAt: now, publishedBy: adminId })
      .where(eq(snapshots.id, id));
    return now;
  });
}
