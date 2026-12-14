import "server-only";
import { and, asc, eq, gt, gte, isNull, lt, ne } from "drizzle-orm";
import {
  availabilityException,
  availabilityRule,
  booking,
  location,
  type AvailabilityExceptionType,
} from "@/db/schema";
import {
  addDays,
  computeDayIntervals,
  eachDate,
  findIntervalForSlot,
  type AvailabilityExceptionInput,
  type AvailabilityRuleInput,
} from "@/lib/availability";
import {
  cancelBookingsInTransaction,
  type AdvisorTransaction,
} from "@/lib/advisorBookingService";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { triggerOutbox } from "@/lib/outbox";
import { reconcileBookingLocations } from "@/lib/locationSync";
import {
  getOsloParts,
  osloDateTimeToUtc,
  toOsloDateString,
} from "@/lib/time";

type Reader = Pick<typeof db, "select">;

export type AdvisorAvailabilityRule = {
  id: number;
  weekday: number;
  startMinute: number;
  endMinute: number;
  locationId: number;
  locationName: string;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
};

export type AdvisorAvailabilityException = {
  id: number;
  date: string;
  type: AvailabilityExceptionType;
  startMinute: number | null;
  endMinute: number | null;
  locationId: number | null;
  locationName: string | null;
  note: string | null;
};

export type AffectedBooking = {
  id: string;
  studentName: string;
  studentEmail: string;
  startAt: string;
  durationMinutes: number;
  categoryName: string | null;
};

export type AvailabilityErrorCode =
  | "notFound"
  | "duplicate"
  | "invalidLocation"
  | "invalidRange";

export class AvailabilityError extends Error {
  code: AvailabilityErrorCode;

  constructor(code: AvailabilityErrorCode, message: string) {
    super(message);
    this.name = "AvailabilityError";
    this.code = code;
  }
}

/** Raised when a change leaves future bookings outside availability. */
export class AvailabilityImpactError extends Error {
  bookings: AffectedBooking[];

  constructor(bookings: AffectedBooking[]) {
    super("The change leaves future bookings outside availability.");
    this.name = "AvailabilityImpactError";
    this.bookings = bookings;
  }
}

const ruleColumns = {
  id: availabilityRule.id,
  weekday: availabilityRule.weekday,
  startMinute: availabilityRule.startMinute,
  endMinute: availabilityRule.endMinute,
  locationId: availabilityRule.locationId,
  locationName: location.name,
  validFrom: availabilityRule.validFrom,
  validTo: availabilityRule.validTo,
  active: availabilityRule.active,
} as const;

const exceptionColumns = {
  id: availabilityException.id,
  date: availabilityException.date,
  type: availabilityException.type,
  startMinute: availabilityException.startMinute,
  endMinute: availabilityException.endMinute,
  locationId: availabilityException.locationId,
  locationName: location.name,
  note: availabilityException.note,
} as const;

async function loadRules(
  reader: Reader,
  advisorId: number,
): Promise<AdvisorAvailabilityRule[]> {
  return reader
    .select(ruleColumns)
    .from(availabilityRule)
    .innerJoin(location, eq(availabilityRule.locationId, location.id))
    .where(eq(availabilityRule.advisorId, advisorId))
    .orderBy(
      asc(availabilityRule.weekday),
      asc(availabilityRule.startMinute),
      asc(availabilityRule.id),
    );
}

async function loadExceptions(
  reader: Reader,
  advisorId: number,
): Promise<AdvisorAvailabilityException[]> {
  return reader
    .select(exceptionColumns)
    .from(availabilityException)
    .leftJoin(
      location,
      eq(availabilityException.locationId, location.id),
    )
    .where(eq(availabilityException.advisorId, advisorId))
    .orderBy(asc(availabilityException.date), asc(availabilityException.id));
}

export async function listAvailabilityRules(
  advisorId: number,
): Promise<AdvisorAvailabilityRule[]> {
  return loadRules(db, advisorId);
}

export async function listAvailabilityExceptions(
  advisorId: number,
): Promise<AdvisorAvailabilityException[]> {
  return loadExceptions(db, advisorId);
}

function toRuleInput(
  rule: Pick<
    AdvisorAvailabilityRule,
    "weekday" | "startMinute" | "endMinute" | "locationId" | "validFrom" | "validTo"
  >,
): AvailabilityRuleInput {
  return {
    weekday: rule.weekday,
    startMinute: rule.startMinute,
    endMinute: rule.endMinute,
    locationId: rule.locationId,
    validFrom: rule.validFrom,
    validTo: rule.validTo,
  };
}

function toExceptionInput(
  exception: Pick<
    AdvisorAvailabilityException,
    "date" | "type" | "startMinute" | "endMinute" | "locationId"
  >,
): AvailabilityExceptionInput {
  return {
    date: exception.date,
    startMinute: exception.startMinute,
    endMinute: exception.endMinute,
    locationId: exception.locationId,
    isAvailable: exception.type !== "blocked",
  };
}

type FutureBooking = {
  id: string;
  studentName: string;
  studentEmail: string;
  startAt: Date;
  durationMinutes: number;
  categoryName: string | null;
};

async function loadFutureBookings(
  reader: Reader,
  advisorId: number,
  now: Date,
): Promise<FutureBooking[]> {
  return reader
    .select({
      id: booking.id,
      studentName: booking.studentName,
      studentEmail: booking.studentEmail,
      startAt: booking.startAt,
      durationMinutes: booking.durationMinutes,
      categoryName: booking.categoryName,
    })
    .from(booking)
    .where(
      and(
        eq(booking.advisorId, advisorId),
        eq(booking.status, "booked"),
        gt(booking.startAt, now),
      ),
    )
    .orderBy(asc(booking.startAt));
}

/** Bookings whose whole appointment no longer fits the availability. */
export function findAffectedBookings(
  rules: AvailabilityRuleInput[],
  exceptions: AvailabilityExceptionInput[],
  bookings: Pick<FutureBooking, "id" | "startAt" | "durationMinutes">[],
): string[] {
  return bookings
    .filter((item) => {
      const date = toOsloDateString(item.startAt);
      const parts = getOsloParts(item.startAt);
      const intervals = computeDayIntervals(date, rules, exceptions);
      const startMinute = parts.hour * 60 + parts.minute;

      return (
        findIntervalForSlot(
          intervals,
          startMinute,
          item.durationMinutes,
        ) === null
      );
    })
    .map((item) => item.id);
}

async function requireLocation(
  reader: Reader,
  locationId: number,
): Promise<void> {
  const rows = await reader
    .select({ id: location.id, active: location.active })
    .from(location)
    .where(eq(location.id, locationId))
    .limit(1);

  if (!rows[0] || !rows[0].active) {
    throw new AvailabilityError(
      "invalidLocation",
      "The location does not exist or is not active.",
    );
  }
}

async function assertNoDuplicateRule(
  reader: Reader,
  advisorId: number,
  input: {
    weekday: number;
    startMinute: number;
    endMinute: number;
    locationId: number;
    validFrom: string | null;
    validTo: string | null;
  },
  ignoreId?: number,
): Promise<void> {
  const rows = await reader
    .select({ id: availabilityRule.id })
    .from(availabilityRule)
    .where(
      and(
        eq(availabilityRule.advisorId, advisorId),
        eq(availabilityRule.weekday, input.weekday),
        eq(availabilityRule.startMinute, input.startMinute),
        eq(availabilityRule.endMinute, input.endMinute),
        eq(availabilityRule.locationId, input.locationId),
        input.validFrom
          ? eq(availabilityRule.validFrom, input.validFrom)
          : isNull(availabilityRule.validFrom),
        input.validTo
          ? eq(availabilityRule.validTo, input.validTo)
          : isNull(availabilityRule.validTo),
        ignoreId ? ne(availabilityRule.id, ignoreId) : undefined,
      ),
    )
    .limit(1);

  if (rows[0]) {
    throw new AvailabilityError(
      "duplicate",
      "An identical rule already exists.",
    );
  }
}

async function assertNoDuplicateException(
  reader: Reader,
  advisorId: number,
  input: {
    date: string;
    type: AvailabilityExceptionType;
    startMinute: number | null;
    endMinute: number | null;
    locationId: number | null;
  },
  ignoreId?: number,
): Promise<void> {
  const rows = await reader
    .select({ id: availabilityException.id })
    .from(availabilityException)
    .where(
      and(
        eq(availabilityException.advisorId, advisorId),
        eq(availabilityException.date, input.date),
        eq(availabilityException.type, input.type),
        input.startMinute === null
          ? isNull(availabilityException.startMinute)
          : eq(availabilityException.startMinute, input.startMinute),
        input.endMinute === null
          ? isNull(availabilityException.endMinute)
          : eq(availabilityException.endMinute, input.endMinute),
        input.locationId === null
          ? isNull(availabilityException.locationId)
          : eq(availabilityException.locationId, input.locationId),
        ignoreId ? ne(availabilityException.id, ignoreId) : undefined,
      ),
    )
    .limit(1);

  if (rows[0]) {
    throw new AvailabilityError(
      "duplicate",
      "An identical exception already exists.",
    );
  }
}

type ImpactOptions = {
  advisorId: number;
  actorUserId: string;
  affectedAction?: "keep" | "cancel";
  now?: Date;
};

/**
 * Recomputes every future booking against the availability as it is now,
 * inside the caller's transaction. Throws and rolls the transaction back when
 * the advisor has not chosen what to do with the affected bookings.
 */
async function handleImpact(
  tx: AdvisorTransaction,
  options: ImpactOptions,
): Promise<boolean> {
  const now = options.now ?? new Date();

  const [rules, exceptions, bookings] = await Promise.all([
    loadRules(tx, options.advisorId),
    loadExceptions(tx, options.advisorId),
    loadFutureBookings(tx, options.advisorId, now),
  ]);

  const affectedIds = findAffectedBookings(
    rules.filter((rule) => rule.active).map(toRuleInput),
    exceptions.map(toExceptionInput),
    bookings,
  );

  if (affectedIds.length === 0) {
    return false;
  }

  if (!options.affectedAction) {
    const byId = new Map(bookings.map((item) => [item.id, item]));
    const affected: AffectedBooking[] = affectedIds.flatMap((id) => {
      const item = byId.get(id);

      return item
        ? [
            {
              id: item.id,
              studentName: item.studentName,
              studentEmail: item.studentEmail,
              startAt: item.startAt.toISOString(),
              durationMinutes: item.durationMinutes,
              categoryName: item.categoryName,
            },
          ]
        : [];
    });

    throw new AvailabilityImpactError(affected);
  }

  if (options.affectedAction === "cancel") {
    await cancelBookingsInTransaction(tx, {
      advisorId: options.advisorId,
      bookingIds: affectedIds,
      actorUserId: options.actorUserId,
      reason: "Tilgjengeligheten ble endret",
      now,
    });

    return true;
  }

  return false;
}

export type RuleWriteInput = {
  weekday: number;
  startMinute: number;
  endMinute: number;
  locationId: number;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
};

export async function createAvailabilityRule(
  options: ImpactOptions & { input: RuleWriteInput },
): Promise<AdvisorAvailabilityRule> {
  const now = options.now ?? new Date();
  await requireLocation(db, options.input.locationId);

  let emailQueued = false;

  const created = await db.transaction(async (tx) => {
    await assertNoDuplicateRule(tx, options.advisorId, options.input);

    const [result] = await tx
      .insert(availabilityRule)
      .values({
        advisorId: options.advisorId,
        ...options.input,
      })
      .$returningId();

    const id = result?.id;

    if (!id) {
      throw new AvailabilityError("notFound", "The rule was not created.");
    }

    emailQueued = await handleImpact(tx, { ...options, now });

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "availabilityRule.created",
        entityType: "availabilityRule",
        entityId: id,
      },
      tx,
    );

    const rows = await loadRules(tx, options.advisorId);

    return rows.find((rule) => rule.id === id) ?? null;
  });

  if (emailQueued) {
    triggerOutbox();
  }

  await reconcileBookingLocations(options.advisorId);

  if (!created) {
    throw new AvailabilityError("notFound", "The rule was not created.");
  }

  return created;
}

export async function updateAvailabilityRule(
  options: ImpactOptions & { id: number; input: RuleWriteInput },
): Promise<AdvisorAvailabilityRule> {
  const now = options.now ?? new Date();
  await requireLocation(db, options.input.locationId);

  let emailQueued = false;

  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: availabilityRule.id })
      .from(availabilityRule)
      .where(
        and(
          eq(availabilityRule.id, options.id),
          eq(availabilityRule.advisorId, options.advisorId),
        ),
      )
      .for("update")
      .limit(1);

    if (!rows[0]) {
      throw new AvailabilityError("notFound", "The rule was not found.");
    }

    await assertNoDuplicateRule(
      tx,
      options.advisorId,
      options.input,
      options.id,
    );

    await tx
      .update(availabilityRule)
      .set(options.input)
      .where(eq(availabilityRule.id, options.id));

    emailQueued = await handleImpact(tx, { ...options, now });

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "availabilityRule.updated",
        entityType: "availabilityRule",
        entityId: options.id,
      },
      tx,
    );

    const updatedRows = await loadRules(tx, options.advisorId);

    return updatedRows.find((rule) => rule.id === options.id) ?? null;
  });

  if (emailQueued) {
    triggerOutbox();
  }

  await reconcileBookingLocations(options.advisorId);

  if (!updated) {
    throw new AvailabilityError("notFound", "The rule was not found.");
  }

  return updated;
}

export async function deleteAvailabilityRule(
  options: ImpactOptions & { id: number },
): Promise<void> {
  const now = options.now ?? new Date();
  let emailQueued = false;

  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: availabilityRule.id })
      .from(availabilityRule)
      .where(
        and(
          eq(availabilityRule.id, options.id),
          eq(availabilityRule.advisorId, options.advisorId),
        ),
      )
      .for("update")
      .limit(1);

    if (!rows[0]) {
      throw new AvailabilityError("notFound", "The rule was not found.");
    }

    await tx
      .delete(availabilityRule)
      .where(eq(availabilityRule.id, options.id));

    emailQueued = await handleImpact(tx, { ...options, now });

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "availabilityRule.deleted",
        entityType: "availabilityRule",
        entityId: options.id,
      },
      tx,
    );
  });

  if (emailQueued) {
    triggerOutbox();
  }

  await reconcileBookingLocations(options.advisorId);
}

export type ExceptionWriteInput = {
  date: string;
  type: AvailabilityExceptionType;
  startMinute: number | null;
  endMinute: number | null;
  locationId: number | null;
  note: string | null;
};

export async function createAvailabilityException(
  options: ImpactOptions & { input: ExceptionWriteInput },
): Promise<AdvisorAvailabilityException> {
  const now = options.now ?? new Date();
  if (options.input.locationId !== null) {
    await requireLocation(db, options.input.locationId);
  }

  let emailQueued = false;

  const created = await db.transaction(async (tx) => {
    await assertNoDuplicateException(tx, options.advisorId, options.input);

    const [result] = await tx
      .insert(availabilityException)
      .values({
        advisorId: options.advisorId,
        date: options.input.date,
        type: options.input.type,
        startMinute: options.input.startMinute,
        endMinute: options.input.endMinute,
        locationId: options.input.locationId,
        note: options.input.note,
        isAvailable: options.input.type !== "blocked",
      })
      .$returningId();

    const id = result?.id;

    if (!id) {
      throw new AvailabilityError("notFound", "The exception was not created.");
    }

    emailQueued = await handleImpact(tx, { ...options, now });

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "availabilityException.created",
        entityType: "availabilityException",
        entityId: id,
      },
      tx,
    );

    const rows = await loadExceptions(tx, options.advisorId);

    return rows.find((item) => item.id === id) ?? null;
  });

  if (emailQueued) {
    triggerOutbox();
  }

  await reconcileBookingLocations(options.advisorId);

  if (!created) {
    throw new AvailabilityError("notFound", "The exception was not created.");
  }

  return created;
}

export async function updateAvailabilityException(
  options: ImpactOptions & { id: number; input: ExceptionWriteInput },
): Promise<AdvisorAvailabilityException> {
  const now = options.now ?? new Date();
  if (options.input.locationId !== null) {
    await requireLocation(db, options.input.locationId);
  }

  let emailQueued = false;

  const updated = await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: availabilityException.id })
      .from(availabilityException)
      .where(
        and(
          eq(availabilityException.id, options.id),
          eq(availabilityException.advisorId, options.advisorId),
        ),
      )
      .for("update")
      .limit(1);

    if (!rows[0]) {
      throw new AvailabilityError("notFound", "The exception was not found.");
    }

    await assertNoDuplicateException(
      tx,
      options.advisorId,
      options.input,
      options.id,
    );

    await tx
      .update(availabilityException)
      .set({
        date: options.input.date,
        type: options.input.type,
        startMinute: options.input.startMinute,
        endMinute: options.input.endMinute,
        locationId: options.input.locationId,
        note: options.input.note,
        isAvailable: options.input.type !== "blocked",
      })
      .where(eq(availabilityException.id, options.id));

    emailQueued = await handleImpact(tx, { ...options, now });

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "availabilityException.updated",
        entityType: "availabilityException",
        entityId: options.id,
      },
      tx,
    );

    const updatedRows = await loadExceptions(tx, options.advisorId);

    return (
      updatedRows.find((item) => item.id === options.id) ?? null
    );
  });

  if (emailQueued) {
    triggerOutbox();
  }

  await reconcileBookingLocations(options.advisorId);

  if (!updated) {
    throw new AvailabilityError("notFound", "The exception was not found.");
  }

  return updated;
}

export async function deleteAvailabilityException(
  options: ImpactOptions & { id: number },
): Promise<void> {
  const now = options.now ?? new Date();
  let emailQueued = false;

  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: availabilityException.id })
      .from(availabilityException)
      .where(
        and(
          eq(availabilityException.id, options.id),
          eq(availabilityException.advisorId, options.advisorId),
        ),
      )
      .for("update")
      .limit(1);

    if (!rows[0]) {
      throw new AvailabilityError("notFound", "The exception was not found.");
    }

    await tx
      .delete(availabilityException)
      .where(eq(availabilityException.id, options.id));

    emailQueued = await handleImpact(tx, { ...options, now });

    await writeAuditLog(
      {
        actorUserId: options.actorUserId,
        action: "availabilityException.deleted",
        entityType: "availabilityException",
        entityId: options.id,
      },
      tx,
    );
  });

  if (emailQueued) {
    triggerOutbox();
  }

  await reconcileBookingLocations(options.advisorId);
}

export type AvailabilityPreviewDay = {
  date: string;
  bookedCount: number;
  windows: Array<{
    startMinute: number;
    endMinute: number;
    locationId: number | null;
    locationName: string | null;
  }>;
};

/**
 * Free windows and the number of booked times for each day in a short range.
 * The preview uses the same computation as the public booking page, so what
 * the advisor sees here is what students will be offered.
 */
export async function getAvailabilityPreview(options: {
  advisorId: number;
  from: string;
  to: string;
}): Promise<AvailabilityPreviewDay[]> {
  const rangeStart = osloDateTimeToUtc(options.from, 0);
  const rangeEnd = osloDateTimeToUtc(addDays(options.to, 1), 0);

  const [rules, exceptions, booked] = await Promise.all([
    loadRules(db, options.advisorId),
    loadExceptions(db, options.advisorId),
    db
      .select({ id: booking.id, startAt: booking.startAt })
      .from(booking)
      .where(
        and(
          eq(booking.advisorId, options.advisorId),
          eq(booking.status, "booked"),
          gte(booking.startAt, rangeStart),
          lt(booking.startAt, rangeEnd),
        ),
      ),
  ]);

  const locationNames = new Map(
    [...rules, ...exceptions]
      .filter((item) => item.locationId !== null)
      .map((item) => [item.locationId, item.locationName] as const),
  );

  const activeRules = rules.filter((rule) => rule.active).map(toRuleInput);
  const exceptionInputs = exceptions.map(toExceptionInput);
  const bookedByDate = new Map<string, number>();

  for (const item of booked) {
    const date = toOsloDateString(item.startAt);
    bookedByDate.set(date, (bookedByDate.get(date) ?? 0) + 1);
  }

  return eachDate(options.from, options.to, 31).map((date) => ({
    date,
    bookedCount: bookedByDate.get(date) ?? 0,
    windows: computeDayIntervals(date, activeRules, exceptionInputs).map(
      (interval) => ({
        ...interval,
        locationName:
          interval.locationId !== null
            ? (locationNames.get(interval.locationId) ?? null)
            : null,
      }),
    ),
  }));
}
