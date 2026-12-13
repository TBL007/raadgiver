/**
 * Runs once when a Next.js server instance starts. In production a missing or
 * invalid TOKEN_ENCRYPTION_KEY must stop the server instead of surfacing when
 * the first booking is created.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "production") {
    const { assertTokenEncryptionKey } = await import("./lib/tokenCrypto");

    assertTokenEncryptionKey();
  }
}
