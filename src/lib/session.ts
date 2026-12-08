import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { UserRole } from "@/db/schema";
import { auth } from "@/lib/auth";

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

/**
 * Ensures the request belongs to one of the given roles.
 * Use this in pages, layouts and server actions; API routes should return
 * 401/403 instead of redirecting.
 */
export async function requireRole(...roles: UserRole[]) {
  const session = await getSession();

  if (!session) {
    redirect("/logg-inn");
  }

  const role = session.user.role;

  if (!roles.includes(role)) {
    redirect("/");
  }

  return session;
}
