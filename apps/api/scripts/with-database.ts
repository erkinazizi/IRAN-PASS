import { loadConfig } from "../src/config";
import { createDatabase, type Database } from "../src/db/client";

/** Runs a command-line task and always closes the connection, so the process can exit. */
export async function withDatabase(task: (db: Database) => Promise<void>): Promise<void> {
  const { db, close } = createDatabase(loadConfig().DATABASE_URL);
  try {
    await task(db);
  } finally {
    await close();
  }
}
