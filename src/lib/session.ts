import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { advisor, type UserRole } from "@/db/schema";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * Reads the current Better Auth session on the server. Database errors fail
 * closed: the visitor is treated as logged out instead of crashing the page.
 * `headers()` is called outside the `try` block so Next.js can interrupt a
 * prerender normally when this runs behind a `<Suspense>` boundary.
 */
export async function getSession() {
  const requestHeaders = await headers();

  try {
    return await auth.api.getSession({ headers: requestHeaders });
  } catch (error) {
    console.error("Failed to read the auth session", error);
    return null;
  }
}

export type AdvisorProfile = typeof advisor.$inferSelect;
export type AppSession = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export type RoleSession = AppSession & {
  /**
   * The advisor row for an advisor session, derived from `session.user.id`.
   * It is null for admins: an admin account does not get advisor access.
   */
  advisor: AdvisorProfile | null;
};

export type AdvisorSession = AppSession & { advisor: AdvisorProfile };

/** Loads the advisor profile that belongs to a signed-in user. */
export async function getAdvisorForUser(
  userId: string,
): Promise<AdvisorProfile | null> {
  const rows = await db
    .select()
    .from(advisor)
    .where(eq(advisor.userId, userId))
    .limit(1);

  return rows[0] ?? null;
}

/**
 * Ensures the request belongs to one of the given roles. The advisor row is
 * always looked up from the session's user id, never from a client-supplied id.
 * Use this in pages, layouts and server actions; API routes should return
 * 401/403 instead of redirecting.
 */
export async function requireRole(...roles: UserRole[]): Promise<RoleSession> {
  const session = await getSession();

  if (!session) {
    redirect("/logg-inn");
  }

  const role = session.user.role;

  if (!roles.includes(role)) {
    redirect("/");
  }

  if (role !== "advisor") {
    return { ...session, advisor: null };
  }

  const profile = await getAdvisorForUser(session.user.id);

  if (!profile) {
    // An advisor account without a profile cannot use the advisor area. Send
    // the user home instead of crashing on a missing row.
    redirect("/");
  }

  return { ...session, advisor: profile };
}

/** Advisor pages and actions: fails closed when the profile row is missing. */
export async function requireAdvisor(): Promise<AdvisorSession> {
  const session = await requireRole("advisor");

  if (!session.advisor) {
    redirect("/");
  }

  return { ...session, advisor: session.advisor };
}
