/**
 * Runs once when a Next.js server instance starts. In production a missing
 * required environment variable or an invalid TOKEN_ENCRYPTION_KEY must stop
 * the server instead of surfacing when the first request arrives. The root
 * layout repeats the environment check, because instrumentation output can be
 * swallowed by the server startup in some Next.js versions.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "edge" || process.env.NODE_ENV !== "production") {
    return;
  }

  const { assertProductionEnv } = await import("./lib/env");
  const { assertTokenEncryptionKey } = await import("./lib/tokenCrypto");

  assertProductionEnv();
  assertTokenEncryptionKey();
}
