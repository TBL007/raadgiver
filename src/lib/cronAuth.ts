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

/**
 * Guards `/api/cron/*`. The routes must only be callable from the server
 * itself, so a request that reached nginx from outside is rejected because it
 * carries `x-forwarded-for`. A missing or wrong secret also gets `false`, and
 * the route responds with 404 so the endpoint does not advertise itself.
 */
export function requireCronSecret(request: Request): boolean {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    return false;
  }

  const forwardedFor = request.headers.get("x-forwarded-for");

  if (forwardedFor !== null) {
    return false;
  }

  const provided = request.headers.get("x-cron-secret");

  if (!provided) {
    return false;
  }

  return safeEqual(provided, secret);
}
