import "server-only";
import type { UserRole } from "@/db/schema";
import { getAdvisorForUser, getSession, type AdvisorProfile, type AppSession } from "@/lib/session";

export type StaffRole = Extract<UserRole, "advisor" | "admin">;

export type StaffRequestAuth =
  | {
      ok: true;
      session: AppSession;
      role: StaffRole;
      advisor: AdvisorProfile | null;
    }
  | { ok: false; status: 401 | 403 };

/**
 * Shared authorization for endpoints that both the advisor and the admin area
 * use, such as locations. Missing session is 401 and an unknown role is 403.
 * An admin never gets an advisor profile.
 */
export async function requireStaffRequest(): Promise<StaffRequestAuth> {
  const session = await getSession();

  if (!session) {
    return { ok: false, status: 401 };
  }

  const role = session.user.role;

  if (role !== "advisor" && role !== "admin") {
    return { ok: false, status: 403 };
  }

  const advisorProfile =
    role === "advisor" ? await getAdvisorForUser(session.user.id) : null;

  return { ok: true, session, role, advisor: advisorProfile };
}

/** JSON error body for a failed staff request. */
export function staffAuthError(
  auth: Extract<StaffRequestAuth, { ok: false }>,
): Response {
  return Response.json(
    { error: auth.status === 401 ? "unauthorized" : "forbidden" },
    { status: auth.status, headers: { "Cache-Control": "no-store" } },
  );
}

