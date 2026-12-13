import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  advisor,
  auditLog,
  booking,
  bookingSlot,
  emailOutbox,
  location,
  user,
  type EmailType,
} from "@/db/schema";
import {
  BOOKING_DURATIONS,
  BOOKING_HORIZON_DAYS,
  SLOT_MINUTES,
  addDays,
  type BookingDuration,
} from "@/lib/availability";
import {
  getBookableSlot,
  getFallbackLocationId,
  getOfferedSlot,
} from "@/lib/availabilityService";
import { getAdvisorCategory } from "@/lib/advisorService";
import { buildManageUrl } from "@/lib/appUrl";
import {
  canManageBooking,
  getCancelDeadlineHours,
  resolveBookingState,
  type BookingLifecycleState,
} from "@/lib/bookingState";
import { db } from "@/lib/db";
import {
  renderBookingEmail,
  type BookingEmailDetails,
  type EmailRecipientRole,
} from "@/lib/emailTemplates";
import { generateManageToken, hashManageToken } from "@/lib/token";
import { toOsloDateString } from "@/lib/time";

export class BookingError extends Error {
  code: "invalidRequest" | "advisorUnavailable" | "slotUnavailable";

  constructor(
    code: BookingError["code"],
    message: string,
  ) {
    super(message);
    this.name = "BookingError";
    this.code = code;
  }
}

export class SlotTakenError extends Error {
  constructor() {
    super("The requested time was just booked by someone else.");
    this.name = "SlotTakenError";
  }
}

/**
 * Errors when the personal token cannot be used for the requested operation.
 * The codes are intentionally coarse: an expired link is reported as
 * `notFound`, so the endpoint does not reveal whether a token once existed.
 */
export class BookingTokenError extends Error {
  code: "notFound" | "tooLate" | "alreadyCancelled";

  constructor(code: BookingTokenError["code"], message: string) {
    super(message);
    this.name = "BookingTokenError";
    this.code = code;
  }
}

export type CreateBookingInput = {
  advisorId: number;
  categoryId: number;
  startAt: string;
  durationMinutes: number;
  studentName: string;
  studentEmail: string;
  reason?: string | null;
  studentPhone?: string | null;
  /** Token for the booking this request replaces, when the student changes. */
  replacesToken?: string | null;
};

export type CreatedBooking = {
  bookingId: string;
  manageToken: string;
  startAt: string;
  endAt: string;
  locationName: string;
  locationAddress: string;
  replacedBookingId: string | null;
};

function isBookingDuration(value: number): value is BookingDuration {
  return (BOOKING_DURATIONS as readonly number[]).includes(value);
}

/** MySQL duplicate-key error, used by the double-booking guarantee. */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    ("code" in error || "errno" in error) &&
    ((error as { code?: string }).code === "ER_DUP_ENTRY" ||
      (error as { errno?: number }).errno === 1062)
  );
}

type EmailContext = Omit<BookingEmailDetails, "type" | "recipientRole">;

function buildOutboxRow({
  bookingId,
  type,
  recipient,
  recipientRole,
  details,
  sendAfter,
}: {
  bookingId: string;
  type: EmailType;
  recipient: string;
  recipientRole: EmailRecipientRole;
  details: EmailContext;
  sendAfter: Date;
}): typeof emailOutbox.$inferInsert {
  const rendered = renderBookingEmail({
    ...details,
    type,
    recipientRole,
  });

  return {
    bookingId,
    type,
    recipient,
    status: "pending",
    attempts: 0,
    sendAfter,
    bodyHtml: rendered.html,
    bodyText: rendered.text,
  };
}

/**
 * Creates a booking, its occupied 15-minute slots and the queued emails in one
 * transaction. A duplicate key on `bookingSlot` means the time was taken.
 *
 * When `replacesToken` is set, the old booking is locked and freed in the same
 * transaction. The old booking stays untouched if anything about the new time
 * fails, because the whole transaction rolls back.
 */
export async function createBooking(
  input: CreateBookingInput,
): Promise<CreatedBooking> {
  if (!isBookingDuration(input.durationMinutes)) {
    throw new BookingError("invalidRequest", "Unsupported booking duration.");
  }

  const start = new Date(input.startAt);

  if (Number.isNaN(start.getTime())) {
    throw new BookingError("invalidRequest", "Invalid start time.");
  }

  const now = new Date();
  const date = toOsloDateString(start);
  const today = toOsloDateString(now);

  if (date < today || date > addDays(today, BOOKING_HORIZON_DAYS)) {
    throw new BookingError(
      "slotUnavailable",
      "The requested date is outside the booking window.",
    );
  }

  const advisorRows = await db
    .select({
      id: advisor.id,
      active: advisor.active,
      name: user.name,
      email: user.email,
    })
    .from(advisor)
    .innerJoin(user, eq(advisor.userId, user.id))
    .where(eq(advisor.id, input.advisorId))
    .limit(1);

  if (!advisorRows[0]?.active) {
    throw new BookingError("advisorUnavailable", "The advisor is not active.");
  }

  const advisorName = advisorRows[0].name;
  const advisorEmail = advisorRows[0].email;

  const chosenCategory = await getAdvisorCategory(
    input.advisorId,
    input.categoryId,
  );

  if (!chosenCategory) {
    throw new BookingError(
      "invalidRequest",
      "The category is not offered by this advisor.",
    );
  }

  // Fail early with a useful code when the token cannot be changed. The
  // transaction below locks the row and repeats the check.
  const replacesToken = input.replacesToken?.trim() || null;
  const replacedBooking = replacesToken
    ? await getBookingByToken(replacesToken, now)
    : null;

  if (replacesToken && !replacedBooking) {
    throw new BookingTokenError("notFound", "The replaced booking was not found.");
  }

  if (replacedBooking && !canManageBooking(replacedBooking.state)) {
    throw new BookingTokenError(
      replacedBooking.state === "locked" ||
        replacedBooking.state === "completed"
        ? "tooLate"
        : "alreadyCancelled",
      "The replaced booking can no longer be changed.",
    );
  }

  const ignoreBookingId =
    replacedBooking && replacedBooking.advisorId === input.advisorId
      ? replacedBooking.id
      : undefined;

  const slot = await getBookableSlot(
    input.advisorId,
    date,
    start.toISOString(),
    input.durationMinutes,
    now,
    ignoreBookingId,
  );

  if (!slot) {
    const offered = await getOfferedSlot(
      input.advisorId,
      date,
      start.toISOString(),
      input.durationMinutes,
      now,
    );

    if (offered) {
      throw new SlotTakenError();
    }

    throw new BookingError(
      "slotUnavailable",
      "The requested time is not available.",
    );
  }

  const locationId =
    slot.locationId ?? (await getFallbackLocationId(input.advisorId));

  if (!locationId) {
    throw new BookingError(
      "slotUnavailable",
      "The advisor has no location for this time.",
    );
  }

  const locationRows = await db
    .select({
      name: location.name,
      address: location.address,
      active: location.active,
    })
    .from(location)
    .where(eq(location.id, locationId))
    .limit(1);

  const place = locationRows[0];

  if (!place?.active) {
    throw new BookingError("slotUnavailable", "The location is not active.");
  }

  const bookingId = randomUUID();
  const manageToken = generateManageToken();
  const manageTokenHash = hashManageToken(manageToken);
  const manageUrl = buildManageUrl(manageToken);
  const end = new Date(start.getTime() + input.durationMinutes * 60 * 1000);
  const reason = input.reason?.trim() ? input.reason.trim() : null;

  const slots = Array.from(
    { length: input.durationMinutes / SLOT_MINUTES },
    (_, index) => ({
      advisorId: input.advisorId,
      slotStart: new Date(start.getTime() + index * SLOT_MINUTES * 60 * 1000),
      bookingId,
    }),
  );

  const changed = Boolean(replacedBooking);
  const emailDetails: EmailContext = {
    studentName: input.studentName,
    advisorName,
    categoryName: chosenCategory.name,
    startAt: start,
    endAt: end,
    durationMinutes: input.durationMinutes,
    locationName: place.name,
    locationAddress: place.address,
    reason,
    manageUrl,
  };

  const reminderSendAfter = new Date(start.getTime() - 24 * 60 * 60 * 1000);
  const outboxRows: (typeof emailOutbox.$inferInsert)[] = [];

  if (changed) {
    // One "changed" email per recipient replaces a separate cancellation, so
    // the student and advisor only get the new time in one message.
    outboxRows.push(
      buildOutboxRow({
        bookingId,
        type: "changed",
        recipient: input.studentEmail,
        recipientRole: "student",
        details: emailDetails,
        sendAfter: now,
      }),
      buildOutboxRow({
        bookingId,
        type: "changed",
        recipient: advisorEmail,
        recipientRole: "advisor",
        details: emailDetails,
        sendAfter: now,
      }),
    );
  } else {
    outboxRows.push(
      buildOutboxRow({
        bookingId,
        type: "confirmation",
        recipient: input.studentEmail,
        recipientRole: "student",
        details: emailDetails,
        sendAfter: now,
      }),
    );
  }

  if (reminderSendAfter.getTime() > now.getTime()) {
    outboxRows.push(
      buildOutboxRow({
        bookingId,
        type: "reminder",
        recipient: input.studentEmail,
        recipientRole: "student",
        details: emailDetails,
        sendAfter: reminderSendAfter,
      }),
    );
  }

  try {
    await db.transaction(async (tx) => {
      if (replacesToken && replacedBooking) {
        const lockedRows = await tx
          .select({
            id: booking.id,
            status: booking.status,
            advisorId: booking.advisorId,
            startAt: booking.startAt,
            endAt: booking.endAt,
          })
          .from(booking)
          .where(eq(booking.manageTokenHash, hashManageToken(replacesToken)))
          .for("update")
          .limit(1);

        const locked = lockedRows[0];

        if (!locked) {
          throw new BookingTokenError(
            "notFound",
            "The replaced booking was not found.",
          );
        }

        const newer = await tx
          .select({ id: booking.id })
          .from(booking)
          .where(eq(booking.replacesBookingId, locked.id))
          .limit(1);

        const state = resolveBookingState({
          status: locked.status,
          startAt: locked.startAt,
          endAt: locked.endAt,
          isReplaced: Boolean(newer[0]),
          now,
        });

        if (!state) {
          throw new BookingTokenError(
            "notFound",
            "The replaced booking has expired.",
          );
        }

        if (!canManageBooking(state)) {
          throw new BookingTokenError(
            state === "locked" || state === "completed"
              ? "tooLate"
              : "alreadyCancelled",
            "The replaced booking can no longer be changed.",
          );
        }

        await tx
          .delete(bookingSlot)
          .where(eq(bookingSlot.bookingId, locked.id));

        await tx
          .update(booking)
          .set({
            status: "cancelledByStudent",
            cancelledAt: now,
            cancelReason: "Endret til ny tid",
            sequence: sql`${booking.sequence} + 1`,
          })
          .where(eq(booking.id, locked.id));

        await tx
          .update(emailOutbox)
          .set({ status: "skipped" })
          .where(
            and(
              eq(emailOutbox.bookingId, locked.id),
              eq(emailOutbox.type, "reminder"),
              eq(emailOutbox.status, "pending"),
            ),
          );

        await tx.insert(auditLog).values({
          action: "booking.changed",
          entityType: "booking",
          entityId: locked.id,
          metadata: { newBookingId: bookingId },
        });
      }

      await tx.insert(booking).values({
        id: bookingId,
        advisorId: input.advisorId,
        studentName: input.studentName,
        studentEmail: input.studentEmail,
        studentPhone: input.studentPhone ?? null,
        startAt: start,
        endAt: end,
        durationMinutes: input.durationMinutes,
        categoryId: chosenCategory.id,
        categoryName: chosenCategory.name,
        reason,
        status: "booked",
        locationId,
        locationName: place.name,
        locationAddress: place.address,
        manageTokenHash,
        replacesBookingId: replacedBooking?.id ?? null,
      });

      await tx.insert(bookingSlot).values(slots);
      await tx.insert(emailOutbox).values(outboxRows);
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new SlotTakenError();
    }

    throw error;
  }

  return {
    bookingId,
    manageToken,
    startAt: start.toISOString(),
    endAt: end.toISOString(),
    locationName: place.name,
    locationAddress: place.address,
    replacedBookingId: replacedBooking?.id ?? null,
  };
}

export type BookingManagementView = {
  id: string;
  advisorId: number;
  categoryId: number | null;
  studentName: string;
  studentEmail: string;
  advisorName: string;
  advisorTitle: string;
  advisorEmail: string;
  startAt: Date;
  endAt: Date;
  durationMinutes: number;
  status: string;
  categoryName: string | null;
  reason: string | null;
  locationName: string;
  locationAddress: string;
  sequence: number;
  cancellationReason: string | null;
  state: BookingLifecycleState;
  cancelDeadlineHours: number;
};

/**
 * Looks up a booking by the plain management token and hashes it first.
 * Returns null for unknown tokens and for links that expired seven days after
 * the booking ended.
 */
export async function getBookingByToken(
  token: string,
  now = new Date(),
): Promise<BookingManagementView | null> {
  const rows = await db
    .select({
      id: booking.id,
      advisorId: booking.advisorId,
      categoryId: booking.categoryId,
      studentName: booking.studentName,
      studentEmail: booking.studentEmail,
      advisorName: user.name,
      advisorTitle: advisor.title,
      advisorEmail: user.email,
      startAt: booking.startAt,
      endAt: booking.endAt,
      durationMinutes: booking.durationMinutes,
      status: booking.status,
      categoryName: booking.categoryName,
      reason: booking.reason,
      // The location is read live, not from the snapshot columns, so a
      // location change made by an advisor shows up on the personal page.
      locationName: location.name,
      locationAddress: location.address,
      sequence: booking.sequence,
      cancellationReason: booking.cancelReason,
    })
    .from(booking)
    .innerJoin(advisor, eq(booking.advisorId, advisor.id))
    .innerJoin(user, eq(advisor.userId, user.id))
    .innerJoin(location, eq(booking.locationId, location.id))
    .where(eq(booking.manageTokenHash, hashManageToken(token)))
    .limit(1);

  const row = rows[0];

  if (!row) {
    return null;
  }

  const newer = await db
    .select({ id: booking.id })
    .from(booking)
    .where(eq(booking.replacesBookingId, row.id))
    .limit(1);

  const state = resolveBookingState({
    status: row.status,
    startAt: row.startAt,
    endAt: row.endAt,
    isReplaced: Boolean(newer[0]),
    now,
  });

  if (!state) {
    return null;
  }

  return {
    ...row,
    state,
    cancelDeadlineHours: getCancelDeadlineHours(),
  };
}

export type BookingPrefill = {
  advisorId: number;
  categoryId: number | null;
  durationMinutes: number;
  studentName: string;
  studentEmail: string;
  reason: string | null;
};

/** Values used to fill the booking form when the student changes a time. */
export async function getBookingPrefill(
  token: string,
  now = new Date(),
): Promise<BookingPrefill | null> {
  const view = await getBookingByToken(token, now);

  if (!view || !canManageBooking(view.state)) {
    return null;
  }

  return {
    advisorId: view.advisorId,
    categoryId: view.categoryId,
    durationMinutes: view.durationMinutes,
    studentName: view.studentName,
    studentEmail: view.studentEmail,
    reason: view.reason,
  };
}

export type CancelledBooking = {
  bookingId: string;
};

/**
 * Cancels a booking through the personal token. One transaction with a row
 * lock makes repeated or concurrent cancellations safe: exactly one wins and
 * the next one sees `alreadyCancelled`.
 */
export async function cancelBookingByToken(
  token: string,
  reason?: string | null,
  now = new Date(),
): Promise<CancelledBooking> {
  const trimmedReason = reason?.trim() ? reason.trim() : null;

  if (trimmedReason && trimmedReason.length > 500) {
    throw new BookingError(
      "invalidRequest",
      "The cancellation reason is too long.",
    );
  }

  const tokenHash = hashManageToken(token);

  return db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: booking.id,
        advisorId: booking.advisorId,
        studentName: booking.studentName,
        studentEmail: booking.studentEmail,
        advisorName: user.name,
        advisorEmail: user.email,
        startAt: booking.startAt,
        endAt: booking.endAt,
        durationMinutes: booking.durationMinutes,
        status: booking.status,
        categoryName: booking.categoryName,
        reason: booking.reason,
        locationName: booking.locationName,
        locationAddress: booking.locationAddress,
      })
      .from(booking)
      .innerJoin(advisor, eq(booking.advisorId, advisor.id))
      .innerJoin(user, eq(advisor.userId, user.id))
      .where(eq(booking.manageTokenHash, tokenHash))
      .for("update")
      .limit(1);

    const row = rows[0];

    if (!row) {
      throw new BookingTokenError("notFound", "The booking was not found.");
    }

    const newer = await tx
      .select({ id: booking.id })
      .from(booking)
      .where(eq(booking.replacesBookingId, row.id))
      .limit(1);

    const state = resolveBookingState({
      status: row.status,
      startAt: row.startAt,
      endAt: row.endAt,
      isReplaced: Boolean(newer[0]),
      now,
    });

    if (!state) {
      throw new BookingTokenError("notFound", "The booking has expired.");
    }

    if (!canManageBooking(state)) {
      throw new BookingTokenError(
        state === "locked" || state === "completed"
          ? "tooLate"
          : "alreadyCancelled",
        "The booking can no longer be cancelled.",
      );
    }

    await tx
      .update(booking)
      .set({
        status: "cancelledByStudent",
        cancelledAt: now,
        cancelReason: trimmedReason,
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

    const emailDetails: EmailContext = {
      studentName: row.studentName,
      advisorName: row.advisorName,
      categoryName: row.categoryName,
      startAt: row.startAt,
      endAt: row.endAt,
      durationMinutes: row.durationMinutes,
      locationName: row.locationName,
      locationAddress: row.locationAddress,
      reason: row.reason,
      cancellationReason: trimmedReason,
      manageUrl: buildManageUrl(token),
    };

    await tx.insert(emailOutbox).values([
      buildOutboxRow({
        bookingId: row.id,
        type: "cancelled",
        recipient: row.studentEmail,
        recipientRole: "student",
        details: emailDetails,
        sendAfter: now,
      }),
      buildOutboxRow({
        bookingId: row.id,
        type: "cancelled",
        recipient: row.advisorEmail,
        recipientRole: "advisor",
        details: emailDetails,
        sendAfter: now,
      }),
    ]);

    await tx.insert(auditLog).values({
      action: "booking.cancelledByStudent",
      entityType: "booking",
      entityId: row.id,
      metadata: { reason: trimmedReason },
    });

    return { bookingId: row.id };
  });
}

export type BookingDetails = {
  id: string;
  studentName: string;
  studentEmail: string;
  advisorName: string;
  startAt: Date;
  endAt: Date;
  durationMinutes: number;
  status: string;
  categoryName: string | null;
  reason: string | null;
  locationName: string;
  locationAddress: string;
  createdAt: Date;
};

/** Kept for the page until it moves to the lifecycle-aware lookup. */
export async function getBookingByManageToken(
  token: string,
): Promise<BookingDetails | null> {
  const view = await getBookingByToken(token);

  if (!view) {
    return null;
  }

  return {
    id: view.id,
    studentName: view.studentName,
    studentEmail: view.studentEmail,
    advisorName: view.advisorName,
    startAt: view.startAt,
    endAt: view.endAt,
    durationMinutes: view.durationMinutes,
    status: view.status,
    categoryName: view.categoryName,
    reason: view.reason,
    locationName: view.locationName,
    locationAddress: view.locationAddress,
    createdAt: new Date(0),
  };
}

export type AdminBookingRow = {
  id: string;
  studentName: string;
  studentEmail: string;
  advisorName: string;
  startAt: Date;
  endAt: Date;
  durationMinutes: number;
  status: string;
  categoryName: string | null;
  locationName: string;
  createdAt: Date;
};

/** Read-only list used by /admin/timer. */
export async function getAllBookings(): Promise<AdminBookingRow[]> {
  return db
    .select({
      id: booking.id,
      studentName: booking.studentName,
      studentEmail: booking.studentEmail,
      advisorName: user.name,
      startAt: booking.startAt,
      endAt: booking.endAt,
      durationMinutes: booking.durationMinutes,
      status: booking.status,
      categoryName: booking.categoryName,
      locationName: booking.locationName,
      createdAt: booking.createdAt,
    })
    .from(booking)
    .innerJoin(advisor, eq(booking.advisorId, advisor.id))
    .innerJoin(user, eq(advisor.userId, user.id))
    .orderBy(desc(booking.startAt));
}

/** Norwegian label for a stored booking status. */
export function bookingStatusLabel(status: string): string {
  switch (status) {
    case "cancelledByStudent":
      return "Avbestilt av elev";
    case "cancelledByAdvisor":
      return "Avbestilt av rådgiver";
    default:
      return "Booket";
  }
}
