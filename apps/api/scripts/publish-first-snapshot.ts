import { z } from "zod";

import { publishFirstSnapshot } from "../src/services/snapshots";
import { withDatabase } from "./with-database";

const id = z.coerce.number().int().positive().safeParse(process.argv[2]);

if (!id.success) {
  console.error("Usage: pnpm visa:publish-first <snapshot id>");
  process.exitCode = 1;
} else {
  await withDatabase(async (db) => {
    const { periodJalali, periodGregorian, entryCount } = await publishFirstSnapshot(db, id.data);
    console.log(
      `Published snapshot ${id.data} (${periodJalali} / ${periodGregorian}) with ${entryCount} countries.`,
    );
  });
}
