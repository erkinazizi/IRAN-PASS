import {
  DOCUMENT_TYPES,
  type DocumentType,
  LOGO_TYPES,
  MAX_DOCUMENT_BYTES,
  MAX_LOGO_BYTES,
} from "@iran-pass/shared";
import { eq } from "drizzle-orm";

import type { Database } from "../db/client";
import { agencies, files } from "../db/schema";
import { AppError } from "./errors";
import type { DatabaseOrTransaction } from "./snapshots";

type FileKind = typeof files.$inferSelect.kind;

const RULES: Record<FileKind, { types: readonly DocumentType[]; maxBytes: number }> = {
  LOGO: { types: LOGO_TYPES, maxBytes: MAX_LOGO_BYTES },
  LICENSE: { types: DOCUMENT_TYPES, maxBytes: MAX_DOCUMENT_BYTES },
  RECEIPT: { types: DOCUMENT_TYPES, maxBytes: MAX_DOCUMENT_BYTES },
};

const SIGNATURES: Record<DocumentType, Buffer> = {
  "application/pdf": Buffer.from("%PDF-"),
  "image/png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  "image/jpeg": Buffer.from([0xff, 0xd8, 0xff]),
};

/** The type according to the first bytes. The type in an upload request can be anything. */
export function detectType(data: Buffer): DocumentType | null {
  return (
    DOCUMENT_TYPES.find((type) => {
      const signature = SIGNATURES[type];
      return data.subarray(0, signature.length).equals(signature);
    }) ?? null
  );
}

export const toFileUrl = (id: string) => `/api/files/${id}`;

/** The new file's id. */
export async function saveFile(
  tx: DatabaseOrTransaction,
  agencyId: number,
  kind: FileKind,
  data: Buffer,
): Promise<string> {
  const { types, maxBytes } = RULES[kind];
  const contentType = detectType(data);
  if (!contentType || !types.includes(contentType) || data.length > maxBytes) {
    throw new AppError("FILE_INVALID");
  }
  const [file] = await tx
    .insert(files)
    .values({ agencyId, kind, contentType, data })
    .returning({ id: files.id });
  if (!file) throw new Error("The file was not saved");
  return file.id;
}

/** Everything that decides who may see a file, without its data. */
export async function findFileAccess(db: Database, id: string) {
  const [row] = await db
    .select({
      ownerUserId: agencies.ownerUserId,
      status: agencies.status,
      logoUrl: agencies.logoUrl,
      kind: files.kind,
    })
    .from(files)
    .innerJoin(agencies, eq(agencies.id, files.agencyId))
    .where(eq(files.id, id));
  if (!row) return null;
  return {
    ownerUserId: row.ownerUserId,
    isPublic: row.kind === "LOGO" && row.status === "VERIFIED" && row.logoUrl === toFileUrl(id),
  };
}

export async function readFile(db: Database, id: string) {
  const [file] = await db
    .select({ contentType: files.contentType, data: files.data })
    .from(files)
    .where(eq(files.id, id));
  return file ?? null;
}
