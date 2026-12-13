import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for the stored booking management token. The token itself is a
 * random 32-byte value, so it has no structure to validate after decryption;
 * the GCM tag is what proves the value is authentic.
 *
 * The stored string is `iv.tag.cipher`, each part base64url. The key is 32
 * random bytes, base64 encoded in TOKEN_ENCRYPTION_KEY.
 */

const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Reads and validates the key. Throws a descriptive error when it is unusable. */
export function getTokenEncryptionKey(): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY;

  if (!raw) {
    throw new Error(
      "TOKEN_ENCRYPTION_KEY is not set. Generate one with `openssl rand -base64 32`.",
    );
  }

  const key = Buffer.from(raw, "base64");

  if (key.length !== KEY_BYTES) {
    throw new Error(
      "TOKEN_ENCRYPTION_KEY must be 32 bytes encoded as base64. Generate one with `openssl rand -base64 32`.",
    );
  }

  return key;
}

/**
 * Called from instrumentation on server startup in production. A missing key
 * would otherwise only surface when the first booking is created.
 */
export function assertTokenEncryptionKey(): void {
  getTokenEncryptionKey();
}

export function encryptToken(token: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", getTokenEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [iv, tag, ciphertext]
    .map((part) => part.toString("base64url"))
    .join(".");
}

/**
 * Decrypts a stored token. Throws when the value is malformed or has been
 * tampered with; callers that only need an optional link wrap this in a
 * try/catch and fall back to the text "Bruk lenken i bekreftelsen din."
 */
export function decryptToken(value: string): string {
  const parts = value.split(".");

  if (parts.length !== 3) {
    throw new Error("The encrypted token has an unexpected format.");
  }

  const [iv, tag, ciphertext] = parts.map((part) =>
    Buffer.from(part, "base64url"),
  );

  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error("The encrypted token has an unexpected format.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getTokenEncryptionKey(),
    iv,
  );

  decipher.setAuthTag(tag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}
