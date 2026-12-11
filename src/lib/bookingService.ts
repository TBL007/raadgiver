import "server-only";
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import {
  advisor,
  booking,
  bookingSlot,
  emailOutbox,
  location,
  user,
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
import { db } from "@/lib/db";
import { renderBookingEmail } from "@/lib/emailTemplates";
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

export type CreateBookingInput = {
  advisorId: number;
  categoryId: number;
  startAt: string;
  durationMinutes: number;
  studentName: string;
  studentEmail: string;
  reason?: string | null;
  studentPhone?: string | null;
};

export type CreatedBooking = {
  bookingId: string;
  manageToken: string;
  startAt: string;
  endAt: string;
  locationName: string;
  locationAddress: string;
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

/**
 * Creates a booking, its occupied 15-minute slots and the queued emails in one
 * transaction. A duplicate key on `bookingSlot` means the time was taken.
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
    })
    .from(advisor)
    .innerJoin(user, eq(advisor.userId, user.id))
    .where(eq(advisor.id, input.advisorId))
    .limit(1);

  if (!advisorRows[0]?.active) {
    throw new BookingError("advisorUnavailable", "The advisor is not active.");
  }

  const advisorName = advisorRows[0].name;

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

  const slot = await getBookableSlot(
    input.advisorId,
    date,
    start.toISOString(),
    input.durationMinutes,
    now,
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

  const locationId = slot.locationId ?? (await getFallbackLocationId(input.advisorId));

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

  const slots = Array.from(
    { length: input.durationMinutes / SLOT_MINUTES },
    (_, index) => ({
      advisorId: input.advisorId,
      slotStart: new Date(start.getTime() + index * SLOT_MINUTES * 60 * 1000),
      bookingId,
    }),
  );

  const emailDetails = {
    studentName: input.studentName,
    advisorName,
    categoryName: chosenCategory.name,
    startAt: start,
    endAt: end,
    durationMinutes: input.durationMinutes,
    locationName: place.name,
    locationAddress: place.address,
    reason: input.reason?.trim() ? input.reason.trim() : null,
    manageUrl,
  };
  const confirmation = renderBookingEmail({
    ...emailDetails,
    type: "confirmation",
    recipientRole: "student",
  });
  const reminder = renderBookingEmail({
    ...emailDetails,
    type: "reminder",
    recipientRole: "student",
  });

  const reminderSendAfter = new Date(start.getTime() - 24 * 60 * 60 * 1000);
  const outboxRows: {
    bookingId: string;
    type: "confirmation" | "reminder";
    recipient: string;
    status: "pending";
    attempts: number;
    sendAfter: Date;
    bodyHtml: string;
    bodyText: string;
  }[] = [
    {
      bookingId,
      type: "confirmation",
      recipient: input.studentEmail,
      status: "pending",
      attempts: 0,
      sendAfter: now,
      bodyHtml: confirmation.html,
      bodyText: confirmation.text,
    },
  ];

  if (reminderSendAfter.getTime() > now.getTime()) {
    outboxRows.push({
      bookingId,
      type: "reminder",
      recipient: input.studentEmail,
      status: "pending",
      attempts: 0,
      sendAfter: reminderSendAfter,
      bodyHtml: reminder.html,
      bodyText: reminder.text,
    });
  }

  try {
    await db.transaction(async (tx) => {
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
        reason: input.reason?.trim() ? input.reason.trim() : null,
        status: "booked",
        locationId,
        locationName: place.name,
        locationAddress: place.address,
        manageTokenHash,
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
  };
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

/** Looks up a booking by the plain management token and hashes it first. */
export async function getBookingByManageToken(
  token: string,
): Promise<BookingDetails | null> {
  const rows = await db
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
      reason: booking.reason,
      locationName: booking.locationName,
      locationAddress: booking.locationAddress,
      createdAt: booking.createdAt,
    })
    .from(booking)
    .innerJoin(advisor, eq(booking.advisorId, advisor.id))
    .innerJoin(user, eq(advisor.userId, user.id))
    .where(eq(booking.manageTokenHash, hashManageToken(token)))
    .limit(1);

  return rows[0] ?? null;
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
