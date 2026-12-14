import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { advisor, booking, bookingSlot, emailOutbox, location, user } from "@/db/schema";
import type { BookingStatus } from "@/db/schema";
import { writeAuditLog } from "@/lib/audit";
import type { AdvisorBookingRecord } from "@/lib/advisorBookings";
import { db } from "@/lib/db";
import { enqueueEmail, triggerOutbox } from "@/lib/outbox";

export const ADVISOR_BOOKING_PAGE_SIZE = 100;
export const ADVISOR_BOOKING_MAX_ROWS = 500;
export const ADVISOR_BOOKING_DEFAULT_DAYS_BACK = 30;
export const ADVISOR_BOOKING_DEFAULT_DAYS_AHEAD = 90;

const DAY_MS = 24 * 60 * 60 * 1000;
const REMINDER_COOLDOWN_MS = 60 * 60 * 1000;

/** Error codes an advisor API route maps to a Norwegian message. */
export type AdvisorBookingErrorCode =
  | "notFound"
  | "notCancellable"
  | "notUpcoming"
  | "notStarted"
  | "notBooked"
  | "reminderTooSoon"
  | "invalidStatus";

export class AdvisorBookingError extends Error {
  code: AdvisorBookingErrorCode;

  constructor(code: AdvisorBookingErrorCode, message: string) {
    super(message);
    this.name = "AdvisorBookingError";
    this.code = code;
  }
}

export type AdvisorBookingRow = {
  id: string;
  studentName: string;
  studentEmail: string;
  startAt: Date;
  endAt: Date;
  durationMinutes: number;
  categoryName: string | null;
  locationName: string;
  locationAddress: string;
  status: BookingStatus;
  reason: string | null;
  createdAt: Date;
  sequence: number;
};

export type AdvisorBookingList = {
  bookings: AdvisorBookingRow[];
  /** True while there are more rows in the range that are not loaded yet. */
  hasMore: boolean;
  /** Name used in email and the calendar feed. */
  advisorName: string;
};

const listColumns = {
  id: booking.id,
  studentName: booking.studentName,
  studentEmail: booking.studentEmail,
  startAt: booking.startAt,
  endAt: booking.endAt,
  durationMinutes: booking.durationMinutes,
  categoryName: booking.categoryName,
  // The location name is read live so a rename shows up in the advisor list.
  locationName: location.name,
  locationAddress: location.address,
  status: booking.status,
  reason: booking.reason,
  createdAt: booking.createdAt,
  sequence: booking.sequence,
} as const;

/** Loads one chunk of the advisor's bookings inside the given range. */
export async function listAdvisorBookings(options: {
  advisorId: number;
  from: Date;
  to: Date;
  offset?: number;
}): Promise<AdvisorBookingList> {
  const offset = Math.max(0, options.offset ?? 0);
  const remaining = ADVISOR_BOOKING_MAX_ROWS - offset;
  const limit = Math.min(ADVISOR_BOOKING_PAGE_SIZE, remaining);

  if (limit <= 0) {
    return { bookings: [], hasMore: false, advisorName: "" };
  }

  const [rows, advisorRows] = await Promise.all([
    db
      .select(listColumns)
      .from(booking)
      .innerJoin(location, eq(booking.locationId, location.id))
      .where(
        and(
          eq(booking.advisorId, options.advisorId),
          gte(booking.startAt, options.from),
          lte(booking.startAt, options.to),
        ),
      )
      .orderBy(asc(booking.startAt), asc(booking.id))
      .limit(limit + 1)
      .offset(offset),
    db
      .select({ name: user.name })
      .from(advisor)
      .innerJoin(user, eq(advisor.userId, user.id))
      .where(eq(advisor.id, options.advisorId))
      .limit(1),
  ]);

  const hasMore = rows.length > limit;
  const bookings = hasMore ? rows.slice(0, limit) : rows;

  return {
    bookings,
    hasMore: hasMore && offset + limit < ADVISOR_BOOKING_MAX_ROWS,
    advisorName: advisorRows[0]?.name ?? "",
  };
}

/** The default view: a month back and three months ahead. */
export function defaultAdvisorBookingRange(now: Date = new Date()): {
  from: Date;
  to: Date;
} {
  return {
    from: new Date(now.getTime() - ADVISOR_BOOKING_DEFAULT_DAYS_BACK * DAY_MS),
    to: new Date(now.getTime() + ADVISOR_BOOKING_DEFAULT_DAYS_AHEAD * DAY_MS),
  };
}

/** Converts a database row to the shape serialized to the client. */
export function toAdvisorBookingRecord(
  row: AdvisorBookingRow,
): AdvisorBookingRecord {
  return {
    id: row.id,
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

type BookingLockRow = {
  id: string;
  status: BookingStatus;
  studentEmail: string;
  advisorEmail: string;
  startAt: Date;
  reminderSentAt: Date | null;
};

export type AdvisorTransaction = Parameters<
  Parameters<typeof db.transaction>[0]
>[0];

/** Frees the slots, queues the emails and records the audit entry. */
async function cancelLockedBooking(
  tx: AdvisorTransaction,
  row: BookingLockRow,
  actorUserId: string,
  reason: string | null,
  now: Date,
  auditAction: string,
): Promise<void> {
  await tx
    .update(booking)
    .set({
      status: "cancelledByAdvisor",
      cancelledAt: now,
      cancelReason: reason,
      sequence: sql`${booking.sequence} + 1`,
    })
    .where(eq(booking.id, row.id));

  await tx.delete(bookingSlot).where(eq(bookingSlot.bookingId, row.id));

  await tx
    .update(emailOutbox)
    .set({ status: "skipped" })
    .where(
      and(
        eq(emailOutbox.bookingId, row.id),
        eq(emailOutbox.type, "reminder"),
        eq(emailOutbox.status, "pending"),
      ),
    );

  await enqueueEmail(
    {
      bookingId: row.id,
      type: "cancelled",
      toEmail: row.studentEmail,
      sendAfter: now,
    },
    tx,
  );
  await enqueueEmail(
    {
      bookingId: row.id,
      type: "cancelled",
      toEmail: row.advisorEmail,
      sendAfter: now,
    },
    tx,
  );

  await writeAuditLog(
    {
      actorUserId,
      action: auditAction,
      entityType: "booking",
      entityId: row.id,
      metadata: { reason },
    },
    tx,
  );
}

/** Locks one booking that belongs to the advisor, or reports it missing. */
async function lockAdvisorBooking(
  tx: AdvisorTransaction,
  advisorId: number,
  bookingId: string,
): Promise<BookingLockRow> {
  const rows = await tx
    .select({
      id: booking.id,
      status: booking.status,
      studentEmail: booking.studentEmail,
      advisorEmail: user.email,
      startAt: booking.startAt,
      reminderSentAt: booking.reminderSentAt,
    })
    .from(booking)
    .innerJoin(advisor, eq(booking.advisorId, advisor.id))
    .innerJoin(user, eq(advisor.userId, user.id))
    .where(and(eq(booking.id, bookingId), eq(booking.advisorId, advisorId)))
    .for("update")
    .limit(1);

  const row = rows[0];

  if (!row) {
    throw new AdvisorBookingError("notFound", "The booking was not found.");
  }

  return row;
}

export type AdvisorCancelResult = {
  bookingId: string;
  status: BookingStatus;
  cancelled: boolean;
};

/**
 * Cancels a booking from the advisor area. Repeated calls are idempotent: a
 * booking that is already cancelled returns success without new email.
 */
export async function cancelAdvisorBooking(options: {
  advisorId: number;
  bookingId: string;
  actorUserId: string;
  reason?: string | null;
  now?: Date;
}): Promise<AdvisorCancelResult> {
  const now = options.now ?? new Date();
  const reason = options.reason?.trim() ? options.reason.trim() : null;

  if (reason && reason.length > 500) {
    throw new AdvisorBookingError("invalidStatus", "The reason is too long.");
  }

  const result: AdvisorCancelResult = await db.transaction(async (tx) => {
    const row = await lockAdvisorBooking(
      tx,
      options.advisorId,
      options.bookingId,
    );

    if (
      row.status === "cancelledByAdvisor" ||
      row.status === "cancelledByStudent"
    ) {
      return { bookingId: row.id, status: row.status, cancelled: false };
    }

    if (row.status !== "booked") {
      throw new AdvisorBookingError(
        "notCancellable",
        "The booking can no longer be cancelled.",
      );
    }

    await cancelLockedBooking(
      tx,
      row,
      options.actorUserId,
      reason,
      now,
      "booking.cancelledByAdvisor",
    );

    return { bookingId: row.id, status: "cancelledByAdvisor", cancelled: true };
  });

  if (result.cancelled) {
    triggerOutbox();
  }

  return result;
}

/**
 * Cancels the bookings a changed availability rule or exception no longer
 * covers. Runs inside the caller's transaction so the rule change and the
 * cancellations commit or roll back together. The caller triggers the outbox
 * after the commit.
 */
export async function cancelBookingsInTransaction(
  tx: AdvisorTransaction,
  options: {
    advisorId: number;
    bookingIds: string[];
    actorUserId: string;
    reason: string;
    now: Date;
  },
): Promise<number> {
  let cancelled = 0;

  for (const bookingId of options.bookingIds) {
    const row = await lockAdvisorBooking(tx, options.advisorId, bookingId);

    if (row.status !== "booked") {
      continue;
    }

    await cancelLockedBooking(
      tx,
      row,
      options.actorUserId,
      options.reason,
      options.now,
      "booking.cancelledForAvailability",
    );
    cancelled += 1;
  }

  return cancelled;
}

export type AdvisorReminderResult = {
  queued: boolean;
};

/**
 * Queues an extra reminder for an upcoming booking. The same booking may only
 * be reminded once per hour, counted from any reminder row (queued, sent or
 * skipped) and from `reminderSentAt`.
 */
export async function sendAdvisorReminder(options: {
  advisorId: number;
  bookingId: string;
  actorUserId: string;
  now?: Date;
}): Promise<AdvisorReminderResult> {
  const now = options.now ?? new Date();
  const cooldownStart = new Date(now.getTime() - REMINDER_COOLDOWN_MS);

  const result = await db.transaction(async (tx) => {
    const row = await lockAdvisorBooking(
      tx,
      options.advisorId,
      options.bookingId,
    );

    if (row.status !== "booked" || row.startAt.getTime() <= now.getTime()) {
      throw new AdvisorBookingError(
        "notUpcoming",
        "The booking is not upcoming.",
      );
    }

    const recent = await tx
      .select({ id: emailOutbox.id })
      .from(emailOutbox)
      .where(
        and(
          eq(emailOutbox.bookingId, row.id),
          eq(emailOutbox.type, "reminder"),
          gte(emailOutbox.createdAt, cooldownStart),
        ),
      )
      .limit(1);

    const recentlySent =
      row.reminderSentAt !== null &&
      row.reminderSentAt.getTime() >= cooldownStart.getTime();

    if (recent[0] || recentlySent) {
      throw new AdvisorBookingError(
        "reminderTooSoon",
        "A reminder was sent less than an hour ago.",
      );
    }

    await enqueueEmail(
      {
        bookingId: row.id,
        type: "reminder",
        toEmail: row.studentEmail,
        sendAfter: now,
      },
      tx,
    );

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "booking.reminderQueued",
        entityType: "booking",
        entityId: row.id,
      },
      tx,
    );

    return { queued: true };
  });

  triggerOutbox();

  return result;
}

export type AdvisorStatusResult = {
  bookingId: string;
  status: BookingStatus;
};

/** Marks a started booking as completed or not attended. */
export async function setAdvisorBookingStatus(options: {
  advisorId: number;
  bookingId: string;
  status: "completed" | "noShow";
  actorUserId: string;
  now?: Date;
}): Promise<AdvisorStatusResult> {
  const now = options.now ?? new Date();

  if (options.status !== "completed" && options.status !== "noShow") {
    throw new AdvisorBookingError("invalidStatus", "Unsupported status.");
  }

  return db.transaction(async (tx) => {
    const row = await lockAdvisorBooking(
      tx,
      options.advisorId,
      options.bookingId,
    );

    if (row.status !== "booked") {
      throw new AdvisorBookingError(
        "notBooked",
        "Only a booked time can be marked.",
      );
    }

    if (row.startAt.getTime() > now.getTime()) {
      throw new AdvisorBookingError(
        "notStarted",
        "The booking has not started yet.",
      );
    }

    await tx
      .update(booking)
      .set({ status: options.status })
      .where(eq(booking.id, row.id));

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: `booking.marked.${options.status}`,
        entityType: "booking",
        entityId: row.id,
      },
      tx,
    );

    return { bookingId: row.id, status: options.status };
  });
}

/** Creates a URL-safe bearer token for the calendar subscription. */
export function generateFeedToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isValidFeedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{20,64}$/.test(token);
}

/**
 * Returns the advisor's subscription token, creating one on first use. The
 * update is guarded with `feedToken IS NULL` so two requests at the same time
 * cannot overwrite each other's token.
 */
export async function getOrCreateFeedToken(
  advisorId: number,
): Promise<string | null> {
  const rows = await db
    .select({ feedToken: advisor.feedToken })
    .from(advisor)
    .where(eq(advisor.id, advisorId))
    .limit(1);

  if (!rows[0]) {
    return null;
  }

  if (rows[0].feedToken) {
    return rows[0].feedToken;
  }

  await db
    .update(advisor)
    .set({ feedToken: generateFeedToken() })
    .where(and(eq(advisor.id, advisorId), isNull(advisor.feedToken)));

  const created = await db
    .select({ feedToken: advisor.feedToken })
    .from(advisor)
    .where(eq(advisor.id, advisorId))
    .limit(1);

  return created[0]?.feedToken ?? null;
}

/** Replaces the feed token. The previous subscription link stops working. */
export async function regenerateFeedToken(options: {
  advisorId: number;
  actorUserId: string;
}): Promise<string> {
  const token = generateFeedToken();

  await db.transaction(async (tx) => {
    await tx
      .update(advisor)
      .set({ feedToken: token })
      .where(eq(advisor.id, options.advisorId));

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "advisor.feedTokenRegenerated",
        entityType: "advisor",
        entityId: options.advisorId,
      },
      tx,
    );
  });

  return token;
}

export type FeedBooking = {
  bookingId: string;
  sequence: number;
  startAt: Date;
  endAt: Date;
  advisorName: string;
  categoryName: string | null;
  locationName: string;
  locationAddress: string;
  reason: string | null;
};

/** Upcoming booked times for the signed-in advisor's calendar download. */
export async function getAdvisorCalendarBookings(
  advisorId: number,
  now: Date = new Date(),
): Promise<FeedBooking[]> {
  return db
    .select({
      bookingId: booking.id,
      sequence: booking.sequence,
      startAt: booking.startAt,
      endAt: booking.endAt,
      advisorName: user.name,
      categoryName: booking.categoryName,
      locationName: location.name,
      locationAddress: location.address,
      reason: booking.reason,
    })
    .from(booking)
    .innerJoin(advisor, eq(booking.advisorId, advisor.id))
    .innerJoin(user, eq(advisor.userId, user.id))
    .innerJoin(location, eq(booking.locationId, location.id))
    .where(
      and(
        eq(booking.advisorId, advisorId),
        eq(booking.status, "booked"),
        gte(booking.startAt, now),
      ),
    )
    .orderBy(asc(booking.startAt));
}

export type AdvisorFeed = {
  advisorName: string;
  bookings: FeedBooking[];
};

/** Public subscription feed, looked up by its bearer token only. */
export async function getAdvisorFeedByToken(
  token: string,
  now: Date = new Date(),
): Promise<AdvisorFeed | null> {
  if (!isValidFeedToken(token)) {
    return null;
  }

  const rows = await db
    .select({ advisorId: advisor.id, advisorName: user.name })
    .from(advisor)
    .innerJoin(user, eq(advisor.userId, user.id))
    .where(eq(advisor.feedToken, token))
    .limit(1);

  const found = rows[0];

  if (!found) {
    return null;
  }

  const bookings = await getAdvisorCalendarBookings(found.advisorId, now);

  return { advisorName: found.advisorName, bookings };
}
