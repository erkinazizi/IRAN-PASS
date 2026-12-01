import { and, eq, sql } from "drizzle-orm";

import type { Config } from "../config";
import type { Database } from "../db/client";
import { snapshots } from "../db/schema";
import {
  downloadPassportIndexCsv,
  PASSPORT_INDEX_CSV_URL,
  parsePassportIndexCsv,
  type SourceEntry,
} from "./passport-index";
import { getPeriods } from "./period";
import { createDraftSnapshot, type DraftResult } from "./snapshots";

export interface SourceUrls {
  primary: string;
  /** Same file format as the primary source. Null if there is none to compare with. */
  secondary: string | null;
}

export function getSourceUrls(
  config: Pick<Config, "PRIMARY_SOURCE_CSV_URL" | "SECONDARY_SOURCE_CSV_URL">,
): SourceUrls {
  return {
    primary: config.PRIMARY_SOURCE_CSV_URL ?? PASSPORT_INDEX_CSV_URL,
    secondary: config.SECONDARY_SOURCE_CSV_URL ?? null,
  };
}

export interface Sources {
  primary: SourceEntry[];
  secondary: SourceEntry[] | null;
}

export type SyncResult =
  | { created: true; draft: DraftResult }
  /** There already is a draft for this month. It may contain an admin's work, so it is kept. */
  | { created: false; snapshotId: number };

/** If either download fails there is no draft, because it would hide missing conflict checks. */
export async function downloadSources({ primary, secondary }: SourceUrls): Promise<Sources> {
  const load = async (url: string) => parsePassportIndexCsv(await downloadPassportIndexCsv(url));
  const [primaryEntries, secondaryEntries] = await Promise.all([
    load(primary),
    secondary === null ? null : load(secondary),
  ]);
  return { primary: primaryEntries, secondary: secondaryEntries };
}

/** Creates this month's DRAFT, at most once. It never publishes anything. */
export async function syncDraft(
  db: Database,
  { primary, secondary }: Sources,
  now: Date = new Date(),
): Promise<SyncResult> {
  return db.transaction(async (tx) => {
    // Two runs at the same time (such as a retry) must not create two drafts.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('iran-pass-sync'))`);

    const { periodJalali } = getPeriods(now);
    const [existing] = await tx
      .select({ id: snapshots.id })
      .from(snapshots)
      .where(and(eq(snapshots.status, "DRAFT"), eq(snapshots.periodJalali, periodJalali)))
      .limit(1);
    if (existing) return { created: false, snapshotId: existing.id };

    return { created: true, draft: await createDraftSnapshot(tx, primary, secondary, now) };
  });
}
