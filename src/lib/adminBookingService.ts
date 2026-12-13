import "server-only";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { advisor, booking, location, user } from "@/db/schema";
import {
  ADVISOR_BOOKING_MAX_ROWS,
  ADVISOR_BOOKING_PAGE_SIZE,
  AdvisorBookingError,
  cancelAdvisorBooking,
  setAdvisorBookingStatus,
  type AdvisorBookingRow,
} from "@/lib/advisorBookingService";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";

export type AdminBookingRow = AdvisorBookingRow & {
  advisorId: number;
  advisorName: string;
};

export type AdminBookingList = {
  bookings: AdminBookingRow[];
  hasMore: boolean;
};

const listColumns = {
  id: booking.id,
  studentName: booking.studentName,
  studentEmail: booking.studentEmail,
  startAt: booking.startAt,
  endAt: booking.endAt,
  durationMinutes: booking.durationMinutes,
  categoryName: booking.categoryName,
  locationName: location.name,
  locationAddress: location.address,
  status: booking.status,
  reason: booking.reason,
  createdAt: booking.createdAt,
  sequence: booking.sequence,
  advisorId: booking.advisorId,
  advisorName: user.name,
} as const;

/** Loads one chunk of every advisor's bookings inside the given range. */
export async function listAdminBookings(options: {
  from: Date;
  to: Date;
  offset?: number;
}): Promise<AdminBookingList> {
  const offset = Math.max(0, options.offset ?? 0);
  const remaining = ADVISOR_BOOKING_MAX_ROWS - offset;
  const limit = Math.min(ADVISOR_BOOKING_PAGE_SIZE, remaining);

  if (limit <= 0) {
    return { bookings: [], hasMore: false };
  }

  const rows = await db
    .select(listColumns)
    .from(booking)
    .innerJoin(location, eq(booking.locationId, location.id))
    .innerJoin(advisor, eq(booking.advisorId, advisor.id))
    .innerJoin(user, eq(advisor.userId, user.id))
    .where(
      and(
        gte(booking.startAt, options.from),
        lte(booking.startAt, options.to),
      ),
    )
    .orderBy(asc(booking.startAt), asc(booking.id))
    .limit(limit + 1)
    .offset(offset);

  const hasMore = rows.length > limit;

  return {
    bookings: hasMore ? rows.slice(0, limit) : rows,
    hasMore: hasMore && offset + limit < ADVISOR_BOOKING_MAX_ROWS,
  };
}

export type AdminBookingRecord = {
  id: string;
  advisorId: number;
  advisorName: string;
  studentName: string;
  studentEmail: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  categoryName: string | null;
  locationName: string;
  locationAddress: string;
  status: AdminBookingRow["status"];
  reason: string | null;
  createdAt: string;
  sequence: number;
};

/** Converts a database row to the shape serialized to the client. */
export function toAdminBookingRecord(row: AdminBookingRow): AdminBookingRecord {
  return {
    id: row.id,
    advisorId: row.advisorId,
    advisorName: row.advisorName,
    studentName: row.studentName,
    studentEmail: row.studentEmail,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
    durationMinutes: row.durationMinutes,
    categoryName: row.categoryName,
    locationName: row.locationName,
    locationAddress: row.locationAddress,
    status: row.status,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    sequence: row.sequence,
  };
}

async function advisorIdForBooking(bookingId: string): Promise<number> {
  const rows = await db
    .select({ advisorId: booking.advisorId })
    .from(booking)
    .where(eq(booking.id, bookingId))
    .limit(1);

  const row = rows[0];

  if (!row) {
    throw new AdvisorBookingError("notFound", "The booking was not found.");
  }

  return row.advisorId;
}

/** Admin cancel: same transaction and email rules as the advisor cancel. */
export async function cancelAdminBooking(options: {
  bookingId: string;
  actorUserId: string;
  reason?: string | null;
  now?: Date;
}) {
  const advisorId = await advisorIdForBooking(options.bookingId);

  return cancelAdvisorBooking({
    advisorId,
    bookingId: options.bookingId,
    actorUserId: options.actorUserId,
    reason: options.reason,
    now: options.now,
  });
}

/** Admin status change: only after the start, only from `booked`. */
export async function setAdminBookingStatus(options: {
  bookingId: string;
  status: "completed" | "noShow";
  actorUserId: string;
  now?: Date;
}) {
  const advisorId = await advisorIdForBooking(options.bookingId);

  return setAdvisorBookingStatus({
    advisorId,
    bookingId: options.bookingId,
    status: options.status,
    actorUserId: options.actorUserId,
    now: options.now,
  });
}

/**
 * Permanently removes a booking that is cancelled, completed, not attended or
 * already ended. Slots and queued email go with it through the foreign keys.
 * The audit row stores the id and status only, never the student's details.
 */
export async function deleteAdminBooking(options: {
  bookingId: string;
  actorUserId: string;
  now?: Date;
}): Promise<void> {
  const now = options.now ?? new Date();

  await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: booking.id,
        status: booking.status,
        endAt: booking.endAt,
      })
      .from(booking)
      .where(eq(booking.id, options.bookingId))
      .for("update")
      .limit(1);

    const row = rows[0];

    if (!row) {
      throw new AdvisorBookingError("notFound", "The booking was not found.");
    }

    const allowed =
      row.status !== "booked" || row.endAt.getTime() <= now.getTime();

    if (!allowed) {
      throw new AdvisorBookingError(
        "notCancellable",
        "An active future booking cannot be deleted.",
      );
    }

    await tx.delete(booking).where(eq(booking.id, row.id));

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "booking.deleted",
        entityType: "booking",
        entityId: row.id,
        metadata: { status: row.status },
      },
      tx,
    );
  });
}
