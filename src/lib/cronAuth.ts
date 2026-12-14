import { timingSafeEqual } from "node:crypto";

/**
 * Compares two strings without leaking their contents through timing. Node
 * throws when the buffers have different lengths, so the length is checked
 * first; the length of a header is not a secret worth hiding.
 */
function safeEqual(provided: string, expected: string): boolean {
  const providedBytes = Buffer.from(provided, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");

  if (providedBytes.length !== expectedBytes.length) {
    return false;
  }

  return timingSafeEqual(providedBytes, expectedBytes);
}

function isLoopbackAddress(entry: string): boolean {
  const value = entry.trim().replace(/^\[|\]$/g, "").toLowerCase();

  return (
    value === "::1" ||
    value === "0:0:0:0:0:0:0:1" ||
    value === "::ffff:127.0.0.1" ||
    value.startsWith("127.")
  );
}

/**
 * The cron routes must only be callable from the server itself. Next.js fills
 * in `x-forwarded-for` even for a local call, so the check looks at the
 * address rather than at the header's presence: every entry must be a loopback
 * address. A request that came through nginx carries the real client address,
 * and a spoofed `X-Forwarded-For: 127.0.0.1` is still followed by the real one.
 */
function isLocalRequest(forwardedFor: string | null): boolean {
  if (forwardedFor === null) {
    return true;
  }

  const entries = forwardedFor
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  if (entries.length === 0) {
    return true;
  }

  return entries.every(isLoopbackAddress);
}

/**
 * Guards `/api/cron/*`. A missing or wrong secret, a missing `CRON_SECRET`, or
 * a request from outside gets `false`, and the route responds with 404 so the
 * endpoint does not advertise itself.
 */
export function requireCronSecret(request: Request): boolean {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    return false;
  }

  const provided = request.headers.get("x-cron-secret");

  if (!provided) {
    return false;
  }

  if (!isLocalRequest(request.headers.get("x-forwarded-for"))) {
    return false;
  }

  return safeEqual(provided, secret);
}
