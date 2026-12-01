import { randomUUID } from "node:crypto";

import postgres from "postgres";

import { createDatabase } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";

// Matches .env.example. Used only to create and drop temporary databases.
const SERVER_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://iranpass:iranpass@localhost:5432/postgres";

async function runOnServer(statement: string): Promise<void> {
  const client = postgres(SERVER_URL, { max: 1 });
  try {
    await client.unsafe(statement);
  } finally {
    await client.end();
  }
}

/** Creates a migrated database with a unique name, so tests never touch existing data. */
export async function createTestDatabase() {
  const name = `iranpass_test_${randomUUID().replaceAll("-", "")}`;
  await runOnServer(`CREATE DATABASE ${name}`);

  const url = new URL(SERVER_URL);
  url.pathname = `/${name}`;
  const { db, close } = createDatabase(url.href);
  await runMigrations(db);

  const drop = async () => {
    await close();
    await runOnServer(`DROP DATABASE ${name} WITH (FORCE)`);
  };
  return { db, url: url.href, drop };
}
