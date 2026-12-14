/**
 * Pure rules for the reminder schedule. Kept free of database and mail imports
 * so the timing can be tested without a running worker.
 */

export const REMINDER_LEAD_MS = 24 * 60 * 60 * 1000;

/**
 * A reminder is only useful if it can still go out at least this long before
 * the booking. A time booked 25 hours ahead gets a reminder one hour later; a
 * time booked 100 minutes ahead gets none.
 */
export const MIN_REMINDER_NOTICE_MS = 60 * 60 * 1000;

/**
 * Returns when the reminder should be sent, or null when the booking is too
 * close for a reminder to make sense.
 */
export function getReminderSendAfter(
  startAt: Date,
  now: Date = new Date(),
): Date | null {
  const sendAfter = new Date(startAt.getTime() - REMINDER_LEAD_MS);

  if (sendAfter.getTime() < now.getTime() + MIN_REMINDER_NOTICE_MS) {
    return null;
  }

  return sendAfter;
}

export type MissedReminderInput = {
  startAt: Date;
  createdAt: Date;
  reminderSentAt: Date | null;
  hasReminderRow: boolean;
  now?: Date;
};

/**
 * Safety-net rule used by `/api/cron/queue-reminders`. It only picks up
 * bookings that were created early enough that a reminder should have been
 * queued at creation time, so a normal booking never gets a duplicate.
 */
export function isEligibleForMissedReminder({
  startAt,
  createdAt,
  reminderSentAt,
  hasReminderRow,
  now = new Date(),
}: MissedReminderInput): boolean {
  if (reminderSentAt || hasReminderRow) {
    return false;
  }

  if (startAt.getTime() <= now.getTime()) {
    return false;
  }

  if (startAt.getTime() > now.getTime() + REMINDER_LEAD_MS) {
    return false;
  }

  return createdAt.getTime() <= startAt.getTime() - 25 * 60 * 60 * 1000;
}
