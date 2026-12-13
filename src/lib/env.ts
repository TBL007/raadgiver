import "server-only";

/** Variables the app cannot run in production without. */
export const REQUIRED_IN_PRODUCTION = [
  "APP_BASE_URL",
  "BETTER_AUTH_URL",
  "BETTER_AUTH_SECRET",
  "DATABASE_URL",
  "TOKEN_ENCRYPTION_KEY",
  "CRON_SECRET",
] as const;

export function missingProductionEnv(
  env: Record<string, string | undefined> = process.env,
): string[] {
  return REQUIRED_IN_PRODUCTION.filter((name) => !env[name]?.trim());
}

let checked = false;

/**
 * Fails with a clear message when production is missing configuration. Called
 * from the root layout, so a broken deployment shows the error immediately
 * instead of failing later inside a mail or auth request. Runs once per process.
 */
export function assertProductionEnv(): void {
  if (checked || process.env.NODE_ENV !== "production") {
    return;
  }

  checked = true;

  const missing = missingProductionEnv();

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables in production: ${missing.join(", ")}`,
    );
  }
}
