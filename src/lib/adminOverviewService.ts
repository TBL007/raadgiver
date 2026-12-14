import "server-only";
import { and, count, desc, eq, gte } from "drizzle-orm";
import { advisor, auditLog, booking, emailOutbox, user } from "@/db/schema";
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

export type AuditLogRecord = {
  id: number;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  metadata: Record<string, unknown> | null;
};

export const AUDIT_LOG_LIMIT = 500;

/** The newest audit rows, read-only, for the admin log page. */
export async function listAuditLog(
  limit: number = AUDIT_LOG_LIMIT,
): Promise<AuditLogRecord[]> {
  const rows = await db
    .select({
      id: auditLog.id,
      actorName: user.name,
      action: auditLog.action,
      entityType: auditLog.entityType,
      entityId: auditLog.entityId,
      createdAt: auditLog.createdAt,
      metadata: auditLog.metadata,
    })
    .from(auditLog)
    .leftJoin(user, eq(auditLog.actorUserId, user.id))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(limit);

  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));
}
