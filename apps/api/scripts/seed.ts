import { seedCountries } from "../src/db/seed";
import { withDatabase } from "./with-database";

await withDatabase(async (db) => {
  console.log(`Seeded ${await seedCountries(db)} countries.`);
});
