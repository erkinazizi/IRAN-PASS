import { sql } from "drizzle-orm";

import type { Database } from "./client";
import { COUNTRIES } from "./country-data";
import { countries } from "./schema";

/** Safe to run again: refreshes names, codes and slugs but keeps tier and maxSponsorSlots. */
export async function seedCountries(db: Database): Promise<number> {
  await db
    .insert(countries)
    .values([...COUNTRIES])
    .onConflictDoUpdate({
      target: countries.iso2,
      set: {
        iso3: sql`excluded.iso3`,
        isoNumeric: sql`excluded.iso_numeric`,
        nameFa: sql`excluded.name_fa`,
        nameEn: sql`excluded.name_en`,
        slug: sql`excluded.slug`,
      },
    });
  return COUNTRIES.length;
}
