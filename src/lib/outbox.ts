import "server-only";
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  lte,
  or,
} from "drizzle-orm";
import {
  advisor,
  auditLog,
  booking,
  emailOutbox,
  location,
  session,
  user,
  verification,
  type EmailType,
} from "@/db/schema";
import { buildManageUrl } from "@/lib/appUrl";
import { db } from "@/lib/db";
import { isDuplicateKeyError } from "@/lib/dbErrors";
import {
  renderEmail,
  type EmailRecipientRole,
  type EmailRenderContext,
} from "@/lib/emailTemplates";
import { isFatalSmtpError, sendMail, type MailMessage } from "@/lib/mail";
import {
  isEligibleForMissedReminder,
  REMINDER_LEAD_MS,
} from "@/lib/reminderRules";
import { decryptToken } from "@/lib/tokenCrypto";

/** Backoff after attempt 1, 2, 3 and 4. Attempt 5 sets the row to failed. */
const BACKOFF_MINUTES = [2, 10, 30, 120];

export const MAX_SEND_ATTEMPTS = 5;

/** A `sending` row claimed longer ago than this is treated as abandoned. */
export const STALE_CLAIM_MS = 10 * 60 * 1000;

export const OUTBOX_HISTORY_DAYS = 30;

export const DEFAULT_RETENTION_MONTHS = 12;

export type MailSender = (message: MailMessage) => Promise<unknown>;

export type EnqueueEmailInput = {
  bookingId: string;
  type: EmailType;
  toEmail: string;
  sendAfter: Date;
};

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Adds one email to the queue. Duplicate-key errors from the unique
 * `(bookingId, type, toEmail, sendAfter)` key are ignored, so both the booking
 * transaction and the reminder safety net can call this repeatedly.
 */
export async function enqueueEmail(
  input: EnqueueEmailInput,
  executor: typeof db | Transaction = db,
): Promise<boolean> {
  try {
    await executor.insert(emailOutbox).values({
      bookingId: input.bookingId,
      type: input.type,
      toEmail: input.toEmail,
      sendAfter: input.sendAfter,
      status: "pending",
      attempts: 0,
    });

    return true;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return false;
    }

    throw error;
  }
}

export type ProcessOutboxOptions = {
  limit?: number;
  now?: Date;
  /** Injected by tests so no SMTP connection is opened. */
  sender?: MailSender;
};

export type OutboxRunResult = {
  claimed: number;
  sent: number;
  skipped: number;
  failed: number;
  retried: number;
  aborted: boolean;
};

type OutboxRow = typeof emailOutbox.$inferSelect;

/**
 * Claims up to `limit` due rows. The locking read with `SKIP LOCKED` makes two
 * overlapping workers pick disjoint rows, and the status change is committed
 * before any message is sent.
 */
async function claimRows(limit: number, now: Date): Promise<OutboxRow[]> {
  const staleBefore = new Date(now.getTime() - STALE_CLAIM_MS);

  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(emailOutbox)
      .where(
        or(
          and(
            eq(emailOutbox.status, "pending"),
            lte(emailOutbox.sendAfter, now),
          ),
          and(
            eq(emailOutbox.status, "sending"),
            lt(emailOutbox.claimedAt, staleBefore),
          ),
        ),
      )
      .orderBy(asc(emailOutbox.sendAfter), asc(emailOutbox.id))
      .limit(limit)
      .for("update", { skipLocked: true });

    if (rows.length === 0) {
      return rows;
    }

    await tx
      .update(emailOutbox)
      .set({ status: "sending", claimedAt: now })
      .where(
        inArray(
          emailOutbox.id,
          rows.map((row) => row.id),
        ),
      );

    return rows;
  });
}

/** Only the error code is stored; Gmail messages can contain the address. */
function safeErrorCode(error: unknown): string {
  if (typeof error !== "object" || error === null) {
    return "sendFailed";
  }

  const details = error as { code?: unknown; responseCode?: unknown };
  const code = typeof details.code === "string" ? details.code : "sendFailed";
  const suffix =
    typeof details.responseCode === "number" ? ` (${details.responseCode})` : "";

  return `${code}${suffix}`.slice(0, 100);
}

function manageUrlFor(row: {
  manageTokenEnc: string | null;
}): string | null {
  if (!row.manageTokenEnc) {
    return null;
  }

  try {
    return buildManageUrl(decryptToken(row.manageTokenEnc));
  } catch {
    // Old rows have no encrypted token, and a rotated key makes existing
    // values unreadable. The email then points to the confirmation instead.
    return null;
  }
}

type LoadedBooking = {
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
  cancellationReason: string | null;
  sequence: number;
  manageTokenEnc: string | null;
  locationName: string;
  locationAddress: string;
};

async function loadBooking(id: string): Promise<LoadedBooking | null> {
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
      cancellationReason: booking.cancelReason,
      sequence: booking.sequence,
      manageTokenEnc: booking.manageTokenEnc,
      locationName: location.name,
      locationAddress: location.address,
    })
    .from(booking)
    .innerJoin(advisor, eq(booking.advisorId, advisor.id))
    .innerJoin(user, eq(advisor.userId, user.id))
    .innerJoin(location, eq(booking.locationId, location.id))
    .where(eq(booking.id, id))
    .limit(1);

  return rows[0] ?? null;
}

function shouldSkip(
  row: OutboxRow,
  loaded: LoadedBooking,
  role: EmailRecipientRole,
  now: Date,
): boolean {
  if (row.type === "reminder") {
    return loaded.status !== "booked" || loaded.startAt.getTime() <= now.getTime();
  }

  if (
    role === "student" &&
    row.type !== "cancelled" &&
    row.type !== "changed" &&
    loaded.status !== "booked"
  ) {
    return true;
  }

  return false;
}

async function markSkipped(id: number): Promise<void> {
  await db
    .update(emailOutbox)
    .set({ status: "skipped", claimedAt: null, lastError: null })
    .where(eq(emailOutbox.id, id));
}

type RowOutcome = "sent" | "skipped";

/**
 * Rows created before phase 4 had no `toEmail` and got an empty value when the
 * column was added. An address that cannot be valid would fail SMTP on every
 * attempt, so it is skipped instead.
 */
function hasUsableAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function processRow(
  row: OutboxRow,
  sender: MailSender,
  now: Date,
): Promise<RowOutcome> {
  if (!hasUsableAddress(row.toEmail)) {
    await markSkipped(row.id);
    return "skipped";
  }

  const loaded = await loadBooking(row.bookingId);

  if (!loaded) {
    await markSkipped(row.id);
    return "skipped";
  }

  const role: EmailRecipientRole =
    row.toEmail === loaded.studentEmail ? "student" : "advisor";

  if (shouldSkip(row, loaded, role, now)) {
    await markSkipped(row.id);
    return "skipped";
  }

  const context: EmailRenderContext = {
    bookingId: loaded.id,
    sequence: loaded.sequence,
    recipientRole: role,
    studentName: loaded.studentName,
    advisorName: loaded.advisorName,
    categoryName: loaded.categoryName,
    startAt: loaded.startAt,
    endAt: loaded.endAt,
    durationMinutes: loaded.durationMinutes,
    locationName: loaded.locationName,
    locationAddress: loaded.locationAddress,
    reason: loaded.reason,
    cancellationReason: loaded.cancellationReason,
    manageUrl: manageUrlFor(loaded),
  };

  const rendered = renderEmail(row.type, context);

  await sender({
    to: row.toEmail,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    attachments: rendered.attachments,
  });

  await db
    .update(emailOutbox)
    .set({
      status: "sent",
      sentAt: now,
      claimedAt: null,
      lastError: null,
    })
    .where(eq(emailOutbox.id, row.id));

  if (row.type === "reminder") {
    await db
      .update(booking)
      .set({ reminderSentAt: now })
      .where(eq(booking.id, row.bookingId));
  }

  return "sent";
}

async function scheduleRetry(
  row: OutboxRow,
  error: unknown,
  now: Date,
): Promise<"retried" | "failed"> {
  const attempts = row.attempts + 1;
  const code = safeErrorCode(error);

  if (attempts >= MAX_SEND_ATTEMPTS) {
    await db
      .update(emailOutbox)
      .set({
        status: "failed",
        attempts,
        lastError: code,
        claimedAt: null,
      })
      .where(eq(emailOutbox.id, row.id));

    return "failed";
  }

  const delayMinutes =
    BACKOFF_MINUTES[Math.min(attempts - 1, BACKOFF_MINUTES.length - 1)];
  const sendAfter = new Date(now.getTime() + delayMinutes * 60 * 1000);

  await db
    .update(emailOutbox)
    .set({
      status: "pending",
      attempts,
      lastError: code,
      claimedAt: null,
      sendAfter,
    })
    .where(eq(emailOutbox.id, row.id));

  return "retried";
}

/**
 * Sends due email. Safe to run from cron every minute and from the background
 * after a booking transaction: a row is claimed once, and a crash leaves a
 * `sending` row that is reclaimed after ten minutes.
 */
export async function processOutbox(
  options: ProcessOutboxOptions = {},
): Promise<OutboxRunResult> {
  const now = options.now ?? new Date();
  const sender = options.sender ?? sendMail;
  const claimed = await claimRows(options.limit ?? 20, now);

  const result: OutboxRunResult = {
    claimed: claimed.length,
    sent: 0,
    skipped: 0,
    failed: 0,
    retried: 0,
    aborted: false,
  };

  const restoreToPending: number[] = [];
  let aborted = false;

  for (const row of claimed) {
    if (aborted) {
      restoreToPending.push(row.id);
      continue;
    }

    try {
      const outcome = await processRow(row, sender, now);

      if (outcome === "sent") {
        result.sent += 1;
      } else {
        result.skipped += 1;
      }
    } catch (error) {
      if (isFatalSmtpError(error)) {
        aborted = true;
        result.aborted = true;
        restoreToPending.push(row.id);
        console.error(
          "[outbox] SMTP authentication or sending limit failure, stopping the run",
          safeErrorCode(error),
        );
        continue;
      }

      const retry = await scheduleRetry(row, error, now);

      if (retry === "failed") {
        result.failed += 1;
      } else {
        result.retried += 1;
      }
    }
  }

  if (restoreToPending.length > 0) {
    await db
      .update(emailOutbox)
      .set({ status: "pending", claimedAt: null })
      .where(inArray(emailOutbox.id, restoreToPending));
  }

  return result;
}

/**
 * Starts a best-effort send after a booking, cancellation or change commits.
 * The cron job is still the safety net, so failures here are only logged.
 */
export function triggerOutbox(): void {
  if (process.env.OUTBOX_AUTO_SEND === "false" || process.env.NODE_ENV === "test") {
    return;
  }

  void processOutbox({ limit: 10 }).catch((error: unknown) => {
    console.error("[outbox] background run failed", safeErrorCode(error));
  });
}

export type QueueRemindersResult = {
  queued: number;
  checked: number;
};

/**
 * Safety net for reminders that were never queued, for example because the
 * booking was created while the worker was down. It only looks at bookings
 * created at least 25 hours before their start and that have no reminder row,
 * so it cannot create a duplicate.
 */
export async function queueMissedReminders(
  now: Date = new Date(),
): Promise<QueueRemindersResult> {
  const upcoming = await db
    .select({
      id: booking.id,
      studentEmail: booking.studentEmail,
      startAt: booking.startAt,
      createdAt: booking.createdAt,
      reminderSentAt: booking.reminderSentAt,
    })
    .from(booking)
    .where(
      and(
        eq(booking.status, "booked"),
        gt(booking.startAt, now),
        lte(booking.startAt, new Date(now.getTime() + REMINDER_LEAD_MS)),
        isNull(booking.reminderSentAt),
      ),
    );

  if (upcoming.length === 0) {
    return { queued: 0, checked: 0 };
  }

  const existing = await db
    .select({ bookingId: emailOutbox.bookingId })
    .from(emailOutbox)
    .where(
      and(
        eq(emailOutbox.type, "reminder"),
        inArray(
          emailOutbox.bookingId,
          upcoming.map((row) => row.id),
        ),
      ),
    );
  const withReminder = new Set(existing.map((row) => row.bookingId));

  let queued = 0;

  for (const row of upcoming) {
    const eligible = isEligibleForMissedReminder({
      startAt: row.startAt,
      createdAt: row.createdAt,
      reminderSentAt: row.reminderSentAt,
      hasReminderRow: withReminder.has(row.id),
      now,
    });

    if (!eligible) {
      continue;
    }

    const inserted = await enqueueEmail({
      bookingId: row.id,
      type: "reminder",
      toEmail: row.studentEmail,
      sendAfter: now,
    });

    if (inserted) {
      queued += 1;
    }
  }

  return { queued, checked: upcoming.length };
}

/** Reads RETENTION_MONTHS, falling back to twelve months. */
export function getRetentionMonths(): number {
  const parsed = Number(process.env.RETENTION_MONTHS);

  return Number.isInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_RETENTION_MONTHS;
}

function monthsAgo(now: Date, months: number): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);

  return cutoff;
}

export type CleanupResult = {
  bookings: number;
  emails: number;
  sessions: number;
  verifications: number;
};

/**
 * Retention job. Bookings that ended more than RETENTION_MONTHS ago are
 * removed; their slots and queued email go with them through the foreign keys.
 * Old terminal outbox rows, expired sessions and expired verification rows are
 * removed as well. One audit row records the counts with no actor.
 */
export async function cleanupOldData(
  now: Date = new Date(),
): Promise<CleanupResult> {
  const bookingCutoff = monthsAgo(now, getRetentionMonths());
  const historyCutoff = new Date(
    now.getTime() - OUTBOX_HISTORY_DAYS * 24 * 60 * 60 * 1000,
  );

  const [emailHeader] = await db
    .delete(emailOutbox)
    .where(
      and(
        inArray(emailOutbox.status, ["sent", "skipped", "failed"]),
        lt(emailOutbox.createdAt, historyCutoff),
      ),
    );

  const [bookingHeader] = await db
    .delete(booking)
    .where(lt(booking.endAt, bookingCutoff));

  const [sessionHeader] = await db
    .delete(session)
    .where(lt(session.expiresAt, now));

  const [verificationHeader] = await db
    .delete(verification)
    .where(lt(verification.expiresAt, now));

  const result: CleanupResult = {
    bookings: bookingHeader.affectedRows,
    emails: emailHeader.affectedRows,
    sessions: sessionHeader.affectedRows,
    verifications: verificationHeader.affectedRows,
  };

  await db.insert(auditLog).values({
    actorUserId: null,
    action: "system.cleanup",
    entityType: "system",
    entityId: "cleanup",
    metadata: result,
  });

  return result;
}
