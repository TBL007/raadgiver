import "server-only";
import {
  getAdvisorForUser,
  getSession,
  type AdvisorProfile,
  type AppSession,
} from "@/lib/session";

export type AdvisorRequestAuth =
  | {
      ok: true;
      session: AppSession;
      advisor: AdvisorProfile;
    }
  | {
      ok: false;
      status: 401 | 403;
    };

/**
 * Authorization for `/api/advisor/*`. The advisor row is derived from the
 * session, never from the request. Missing session is 401, another role is 403,
 * and an admin account does not inherit advisor access.
 */
export async function requireAdvisorRequest(): Promise<AdvisorRequestAuth> {
  const session = await getSession();

  if (!session) {
    return { ok: false, status: 401 };
  }

  if (session.user.role !== "advisor") {
    return { ok: false, status: 403 };
  }

  const advisor = await getAdvisorForUser(session.user.id);

  if (!advisor) {
    return { ok: false, status: 403 };
  }

  return { ok: true, session, advisor };
}

/** JSON error body for a failed advisor request. */
export function advisorAuthError(
  auth: Extract<AdvisorRequestAuth, { ok: false }>,
): Response {
  return Response.json(
    { error: auth.status === 401 ? "unauthorized" : "forbidden" },
    { status: auth.status, headers: { "Cache-Control": "no-store" } },
  );
}
