/**
 * In-memory per-email limit for login codes. Better Auth rate limits the
 * send-code endpoint per IP; this adds a second bucket per address so an
 * attacker cannot spam one inbox from many addresses.
 *
 * The bucket is per server process. The IP limit and the queue in Better Auth
 * remain the shared guard when several instances run behind a proxy.
 */
export const OTP_SEND_WINDOW_MS = 60_000;
export const OTP_SEND_MAX_PER_EMAIL = 3;

const buckets = new Map<string, number[]>();

function pruneExpired(now: number) {
  const cutoff = now - OTP_SEND_WINDOW_MS;

  for (const [key, timestamps] of buckets) {
    if ((timestamps[timestamps.length - 1] ?? 0) <= cutoff) {
      buckets.delete(key);
    }
  }
}

/** Returns true when another code may be sent to the address now. */
export function consumeOtpSend(
  email: string,
  now: number = Date.now(),
): boolean {
  const key = email.trim().toLowerCase();
  const cutoff = now - OTP_SEND_WINDOW_MS;

  pruneExpired(now);

  const recent = (buckets.get(key) ?? []).filter(
    (timestamp) => timestamp > cutoff,
  );

  if (recent.length >= OTP_SEND_MAX_PER_EMAIL) {
    buckets.set(key, recent);
    return false;
  }

  recent.push(now);
  buckets.set(key, recent);

  return true;
}

/** Clears the buckets. Only for tests. */
export function resetOtpSendLimit() {
  buckets.clear();
}
