import { VisaStatus } from "@iran-pass/shared";

import { loadConfig } from "../src/config";
import { createDraftSnapshot } from "../src/services/snapshots";
import { downloadSources, getSourceUrls } from "../src/services/sync";
import { withDatabase } from "./with-database";

// Only ever creates a DRAFT. Publishing is a separate, manual step.
const { primary: entries, secondary } = await downloadSources(getSourceUrls(loadConfig()));

await withDatabase(async (db) => {
  const draft = await createDraftSnapshot(db, entries, secondary);
  console.log(
    `Created DRAFT snapshot ${draft.snapshotId} (${draft.periodJalali} / ${draft.periodGregorian}) with ${entries.length} countries.`,
  );

  const unknown = entries.filter(({ status }) => status === VisaStatus.UNKNOWN);
  if (unknown.length > 0) {
    console.warn("Unrecognized values saved as UNKNOWN, please review:");
    for (const { countryIso2, raw } of unknown) console.warn(`  ${countryIso2}: "${raw}"`);
  }

  if (!draft.changes) {
    console.log("Nothing is published yet, so there is nothing to compare with.");
    return;
  }
  console.log(`${draft.changes.length} change(s) compared with the published snapshot:`);
  const describe = (state: { status: string; maxStayDays: number | null } | null) =>
    state ? `${state.status}${state.maxStayDays ? ` (${state.maxStayDays} days)` : ""}` : "none";
  for (const { type, countryIso2, before, after } of draft.changes) {
    console.log(`  ${countryIso2} ${type}: ${describe(before)} -> ${describe(after)}`);
  }
});
