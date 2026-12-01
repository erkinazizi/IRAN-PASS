import { desc, eq, sql } from "drizzle-orm";

import type { Database } from "../db/client";
import { countries, snapshots, visaEntries } from "../db/schema";
import { diffEntries, type VisaChange } from "./diff";
import { buildDraftEntries } from "./draft-entries";
import type { SourceEntry } from "./passport-index";
import { getPeriods } from "./period";

export type DatabaseOrTransaction =
  Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function findLatestPublishedSnapshot(db: DatabaseOrTransaction) {
  const [snapshot] = await db
    .select()
    .from(snapshots)
    .where(eq(snapshots.status, "PUBLISHED"))
    .orderBy(desc(snapshots.publishedAt), desc(snapshots.id))
    .limit(1);
  return snapshot;
}

const toDiffable = ({
  countryIso2,
  status,
  maxStayDays,
}: Pick<typeof visaEntries.$inferInsert, "countryIso2" | "status" | "maxStayDays">) => ({
  countryIso2,
  status,
  maxStayDays: maxStayDays ?? null,
});

export interface DraftResult {
  snapshotId: number;
  periodJalali: string;
  periodGregorian: string;
  /** Null when nothing has been published yet, so there is nothing to compare with. */
  changes: VisaChange[] | null;
}

/**
 * Saves source data as a new DRAFT, keeping the published data that it does not change, and
 * compares the two.
 */
export async function createDraftSnapshot(
  db: DatabaseOrTransaction,
  entries: readonly SourceEntry[],
  secondSource: readonly SourceEntry[] | null = null,
  now: Date = new Date(),
): Promise<DraftResult> {
  return db.transaction(async (tx) => {
    const known = new Set(
      (await tx.select({ iso2: countries.iso2 }).from(countries)).map(({ iso2 }) => iso2),
    );
    const missing = entries.filter(({ countryIso2 }) => !known.has(countryIso2));
    if (missing.length > 0) {
      const codes = missing.map(({ countryIso2 }) => countryIso2).join(", ");
      throw new Error(`Countries not in the database (run the seed first?): ${codes}`);
    }

    const periods = getPeriods(now);
    const [draft] = await tx
      .insert(snapshots)
      .values({ ...periods, status: "DRAFT", createdAt: now })
      .returning({ id: snapshots.id });
    if (!draft) throw new Error("Creating the draft snapshot returned no row");

    const published = await findLatestPublishedSnapshot(tx);
    const previous =
      published &&
      (await tx.select().from(visaEntries).where(eq(visaEntries.snapshotId, published.id)));
    const draftEntries = buildDraftEntries(entries, secondSource, previous ?? []);
    await tx
      .insert(visaEntries)
      .values(draftEntries.map((entry) => ({ ...entry, snapshotId: draft.id })));

    return {
      snapshotId: draft.id,
      ...periods,
      changes: previous ? diffEntries(previous, draftEntries.map(toDiffable)) : null,
    };
  });
}

/**
 * Publishes a draft by hand when nothing has been published yet. Later snapshots must go
 * through the admin review (Phase 5), so this refuses to run a second time.
 */
export async function publishFirstSnapshot(
  db: Database,
  snapshotId: number,
  now: Date = new Date(),
) {
  return db.transaction(async (tx) => {
    // Two concurrent runs must not both see "nothing published yet".
    await tx.execute(sql`LOCK TABLE ${snapshots} IN SHARE ROW EXCLUSIVE MODE`);

    const published = await findLatestPublishedSnapshot(tx);
    if (published) {
      throw new Error(`Snapshot ${published.id} is already published; this is not the first one`);
    }

    const [snapshot] = await tx.select().from(snapshots).where(eq(snapshots.id, snapshotId));
    if (!snapshot) throw new Error(`Snapshot ${snapshotId} does not exist`);
    if (snapshot.status !== "DRAFT") {
      throw new Error(`Snapshot ${snapshotId} is ${snapshot.status}, not DRAFT`);
    }

    const entryCount = await tx.$count(visaEntries, eq(visaEntries.snapshotId, snapshotId));
    if (entryCount === 0) throw new Error(`Snapshot ${snapshotId} has no entries`);

    await tx
      .update(snapshots)
      .set({ status: "PUBLISHED", publishedAt: now })
      .where(eq(snapshots.id, snapshotId));
    return { ...snapshot, entryCount };
  });
}
