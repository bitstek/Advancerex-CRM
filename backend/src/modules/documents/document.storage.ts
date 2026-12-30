import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const STORAGE_ROOT = path.resolve(process.cwd(), ".storage", "quarantine");

function safeFilePath(brokerId: string, docId: string): string {
  const cleanBroker = brokerId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const cleanDoc = docId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(STORAGE_ROOT, cleanBroker, `${cleanDoc}.pdf`);
}

/**
 * Stores raw uploaded PDF bytes in private local quarantine storage.
 * Swap this adapter with AWS S3 presigned URLs when S3_BUCKET is configured.
 */
export async function saveQuarantineFile(
  brokerId: string,
  docId: string,
  bytes: Buffer
): Promise<{ storageKey: string; size: number }> {
  const target = safeFilePath(brokerId, docId);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, bytes);
  return {
    storageKey: `${brokerId}/${docId}.pdf`,
    size: bytes.length,
  };
}

export async function readQuarantineFile(
  brokerId: string,
  docId: string
): Promise<Buffer | null> {
  const target = safeFilePath(brokerId, docId);
  try {
    return await fs.readFile(target);
  } catch {
    return null;
  }
}

export function inspectPdfBuffer(buf: Buffer): {
  validPdf: boolean;
  sha256: string;
  size: number;
} {
  const header = buf.subarray(0, 5).toString("ascii");
  const validPdf = header === "%PDF-";
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  return { validPdf, sha256, size: buf.length };
}
