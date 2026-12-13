/**
 * MySQL/MariaDB duplicate-key error, used by unique constraints. Drizzle wraps
 * driver errors in a query error, so the driver code lives on `cause`.
 */
export function isDuplicateKeyError(error: unknown): boolean {
  let current: unknown = error;

  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (typeof current !== "object") {
      return false;
    }

    const details = current as {
      code?: unknown;
      errno?: unknown;
      cause?: unknown;
    };

    if (details.code === "ER_DUP_ENTRY" || details.errno === 1062) {
      return true;
    }

    current = details.cause;
  }

  return false;
}
