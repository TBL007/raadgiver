/** MySQL/MariaDB duplicate-key error, used by unique constraints. */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    ("code" in error || "errno" in error) &&
    ((error as { code?: string }).code === "ER_DUP_ENTRY" ||
      (error as { errno?: number }).errno === 1062)
  );
}
