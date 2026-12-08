import { createHash, randomBytes } from "node:crypto";

const TOKEN_BYTES = 32;

/** Creates a URL-safe management token. The plain token is never stored. */
export function generateManageToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/** Hashes a management token for storage in `booking.manageTokenHash`. */
export function hashManageToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
