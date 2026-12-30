import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Symmetric secret encryption (AES-256-GCM) for stored GitHub tokens.
 * - Production/persistent setups MUST set FRAMEBOARD_ENCRYPTION_KEY.
 * - Dev fallback derives an ephemeral key in memory so tokens never persist in plaintext.
 */
let fallbackKey: Buffer | null = null;

function getEncryptionKey(): { key: Buffer; ephemeral: boolean } {
  const raw = process.env.FRAMEBOARD_ENCRYPTION_KEY?.trim();
  if (raw) {
    return { key: createHash("sha256").update(raw).digest(), ephemeral: false };
  }
  if (!fallbackKey) {
    fallbackKey = randomBytes(32);
  }
  return { key: fallbackKey, ephemeral: true };
}

export function isPersistentEncryptionConfigured(): boolean {
  return Boolean(process.env.FRAMEBOARD_ENCRYPTION_KEY?.trim());
}

export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

export function encryptSecret(plaintext: string): { ciphertext: string; ephemeral: boolean } {
  const { key, ephemeral } = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${enc.toString("base64url")}`,
    ephemeral,
  };
}

export function decryptSecret(encoded: string): string {
  const parts = encoded.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted secret format.");
  }
  const { key } = getEncryptionKey();
  const iv = Buffer.from(parts[1], "base64url");
  const tag = Buffer.from(parts[2], "base64url");
  const data = Buffer.from(parts[3], "base64url");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Invalid encrypted secret parameters.");
  }
  const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
