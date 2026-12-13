import "server-only";
import { and, count, eq, gte } from "drizzle-orm";
import { advisor, booking, emailOutbox } from "@/db/schema";
import { db } from "@/lib/db";

export type AdminOverviewCounters = {
  upcomingBookings: number;
  requestsLastWeek: number;
  activeAdvisors: number;
  failedEmails: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** The four numbers on the admin overview, each linked to its list page. */
export async function getAdminOverviewCounters(
  now: Date = new Date(),
): Promise<AdminOverviewCounters> {
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);

  const [upcoming, recent, activeAdvisors, failed] = await Promise.all([
    db
      .select({ value: count() })
      .from(booking)
      .where(and(eq(booking.status, "booked"), gte(booking.startAt, now))),
    db
      .select({ value: count() })
      .from(booking)
      .where(gte(booking.createdAt, weekAgo)),
    db
      .select({ value: count() })
      .from(advisor)
      .where(eq(advisor.active, true)),
    db
      .select({ value: count() })
      .from(emailOutbox)
      .where(eq(emailOutbox.status, "failed")),
  ]);

  return {
    upcomingBookings: upcoming[0]?.value ?? 0,
    requestsLastWeek: recent[0]?.value ?? 0,
    activeAdvisors: activeAdvisors[0]?.value ?? 0,
    failedEmails: failed[0]?.value ?? 0,
  };
}
