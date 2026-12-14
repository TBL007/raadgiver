const FALLBACK_BASE_URL = "http://localhost:3000";

/**
 * Public base URL used in emails and calendar files. The request origin is not
 * used because queued email is rendered outside a request.
 */
export function getAppBaseUrl(): string {
  const value =
    process.env.APP_BASE_URL ??
    process.env.BETTER_AUTH_URL ??
    FALLBACK_BASE_URL;

  try {
    return new URL(value).origin;
  } catch {
    return FALLBACK_BASE_URL;
  }
}

/** Absolute link to the personal booking page. */
export function buildManageUrl(token: string): string {
  return `${getAppBaseUrl()}/time/${encodeURIComponent(token)}`;
}
