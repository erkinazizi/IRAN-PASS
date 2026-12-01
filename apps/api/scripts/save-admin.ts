/** Creates an admin or changes an admin's password: pnpm admin:save you@example.com */
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

import { saveAdmin } from "../src/services/auth";
import { withDatabase } from "./with-database";

/**
 * Passwords are typed, not arguments, so they are not saved in the shell's history.
 *
 * One reader asks every question. Creating it turns off the terminal's own echo, so it must exist
 * before the first question appears and stay open until the last answer. Otherwise, anything typed
 * too early would be visible.
 */
async function askHidden(questions: readonly string[]): Promise<string[]> {
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const reader = createInterface({ input: process.stdin, output: silent, terminal: true });
  try {
    const answers: string[] = [];
    for (const question of questions) {
      process.stdout.write(question);
      answers.push(await reader.question(""));
      process.stdout.write("\n");
    }
    return answers;
  } finally {
    reader.close();
  }
}

const email = process.argv[2];
if (!email || !process.stdin.isTTY) {
  console.error("Usage, in a terminal: pnpm admin:save <email>");
  process.exitCode = 1;
} else {
  const [password = "", repeated] = await askHidden([
    "Password (at least 12 characters): ",
    "Repeat the password: ",
  ]);
  if (password !== repeated) {
    console.error("The passwords are different. Nothing was saved.");
    process.exitCode = 1;
  } else {
    await withDatabase(async (db) => {
      const result = await saveAdmin(db, email, password);
      console.log(
        result === "created" ? "Admin created." : "Password changed. Please log in again.",
      );
    });
  }
}
