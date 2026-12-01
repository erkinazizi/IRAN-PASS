import { createHash, randomBytes } from "node:crypto";

import { adminPasswordSchema, emailSchema } from "@iran-pass/shared";
import { and, eq, gt, lte } from "drizzle-orm";

import type { Database } from "../db/client";
import { sessions, users } from "../db/schema";
import { hashPassword, verifyPassword } from "./passwords";

export const SESSION_SECONDS = 12 * 60 * 60;

export interface AdminUser {
  id: number;
  email: string;
}

/** Only a hash is stored, so a leaked database cannot be used to log in. */
const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");

// Checked when no such admin exists, so the response time does not reveal which emails do.
const dummyHash = hashPassword(randomBytes(32).toString("base64url"));

/** A new session's token, or null if the email or password is wrong. */
export async function logIn(
  db: Database,
  email: string,
  password: string,
  now = new Date(),
): Promise<{ token: string; user: AdminUser } | null> {
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.email, email), eq(users.role, "ADMIN")));
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
  if (!user || !valid) return null;

  await db.delete(sessions).where(lte(sessions.expiresAt, now));
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId: user.id,
    expiresAt: new Date(now.getTime() + SESSION_SECONDS * 1000),
  });
  return { token, user: { id: user.id, email: user.email } };
}

export async function findAdmin(
  db: Database,
  token: string,
  now = new Date(),
): Promise<AdminUser | null> {
  const [row] = await db
    .select({ id: users.id, email: users.email })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, now),
        eq(users.role, "ADMIN"),
      ),
    );
  return row ?? null;
}

export async function logOut(db: Database, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

/** Creates an admin, or changes an existing admin's password and logs out all their sessions. */
export async function saveAdmin(
  db: Database,
  rawEmail: string,
  rawPassword: string,
): Promise<"created" | "updated"> {
  const email = emailSchema.parse(rawEmail);
  const passwordHash = await hashPassword(adminPasswordSchema.parse(rawPassword));

  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(users).where(eq(users.email, email)).for("update");
    if (!existing) {
      await tx.insert(users).values({ email, passwordHash, role: "ADMIN" });
      return "created";
    }
    // Never turn an agency's account into an admin.
    if (existing.role !== "ADMIN") throw new Error(`${email} belongs to a non-admin account`);
    await tx.update(users).set({ passwordHash }).where(eq(users.id, existing.id));
    await tx.delete(sessions).where(eq(sessions.userId, existing.id));
    return "updated";
  });
}
