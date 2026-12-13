import "server-only";
import { getSession, type AppSession } from "@/lib/session";

export type AdminRequestAuth =
  | { ok: true; session: AppSession }
  | { ok: false; status: 401 | 403 };

/**
 * Authorization for `/api/admin/*`. Missing session is 401 and any other role
 * is 403. The role comes from the session only, never from the request.
 */
export async function requireAdminRequest(): Promise<AdminRequestAuth> {
  const session = await getSession();

  if (!session) {
    return { ok: false, status: 401 };
  }

  if (session.user.role !== "admin") {
    return { ok: false, status: 403 };
  }

  return { ok: true, session };
}

/** JSON error body for a failed admin request. */
export function adminAuthError(
  auth: Extract<AdminRequestAuth, { ok: false }>,
): Response {
  return Response.json(
    { error: auth.status === 401 ? "unauthorized" : "forbidden" },
    { status: auth.status, headers: { "Cache-Control": "no-store" } },
  );
}
