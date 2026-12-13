/**
 * Pure booking lifecycle rules. Kept free of database access so the edge
 * cases (deadline, expiry, replaced bookings) can be tested directly.
 */

export const DEFAULT_CANCEL_DEADLINE_HOURS = 2;

/** How long the personal link keeps working after the booking has ended. */
export const MANAGE_LINK_VALID_DAYS_AFTER_END = 7;

export type BookingLifecycleState =
  | "upcoming"
  | "locked"
  | "cancelled"
  | "replaced"
  | "completed";

/** Reads CANCEL_DEADLINE_HOURS, falling back to two hours. */
export function getCancelDeadlineHours(): number {
  const raw = process.env.CANCEL_DEADLINE_HOURS;

  if (!raw) {
    return DEFAULT_CANCEL_DEADLINE_HOURS;
  }

  const parsed = Number(raw);

  return Number.isFinite(parsed) && parsed >= 0
    ? parsed
    : DEFAULT_CANCEL_DEADLINE_HOURS;
}

/** The personal link stops working seven days after the booking ended. */
export function isManageTokenExpired(endAt: Date, now = new Date()): boolean {
  const expiresAt =
    endAt.getTime() + MANAGE_LINK_VALID_DAYS_AFTER_END * 24 * 60 * 60 * 1000;

  return now.getTime() > expiresAt;
}

export type ResolveBookingStateInput = {
  status: string;
  startAt: Date;
  endAt: Date;
  /** True when a newer booking points at this one with replacesBookingId. */
  isReplaced: boolean;
  now?: Date;
  cancelDeadlineHours?: number;
};

/**
 * Resolves what the student may do on the personal page. Returns null when
 * the link has expired and should be treated as unknown.
 */
export function resolveBookingState({
  status,
  startAt,
  endAt,
  isReplaced,
  now = new Date(),
  cancelDeadlineHours = getCancelDeadlineHours(),
}: ResolveBookingStateInput): BookingLifecycleState | null {
  if (isManageTokenExpired(endAt, now)) {
    return null;
  }

  if (isReplaced) {
    return "replaced";
  }

  if (status === "completed" || status === "noShow") {
    return "completed";
  }

  if (status !== "booked") {
    return "cancelled";
  }

  if (endAt.getTime() <= now.getTime()) {
    return "completed";
  }

  const deadline = startAt.getTime() - cancelDeadlineHours * 60 * 60 * 1000;

  if (now.getTime() >= deadline) {
    return "locked";
  }

  return "upcoming";
}

/** True when the student can still change or cancel through the link. */
export function canManageBooking(state: BookingLifecycleState): boolean {
  return state === "upcoming";
}
