import {
  getOsloParts,
  osloDateTimeToUtc,
  toOsloDateString,
} from "./time";

/** All bookings occupy the advisor's time in 15-minute blocks. */
export const SLOT_MINUTES = 15;

export const BOOKING_DURATIONS = [15, 30, 45] as const;
export type BookingDuration = (typeof BOOKING_DURATIONS)[number];

export const DEFAULT_BOOKING_DURATION: BookingDuration = 30;

/** How many days ahead a student can book. */
export const BOOKING_HORIZON_DAYS = 30;

export type AvailabilityRuleInput = {
  weekday: number;
  startMinute: number;
  endMinute: number;
  locationId: number;
  validFrom: string | null;
  validTo: string | null;
};

export type AvailabilityExceptionInput = {
  date: string;
  startMinute: number | null;
  endMinute: number | null;
  locationId: number | null;
  isAvailable: boolean;
};

export type MinuteInterval = {
  startMinute: number;
  endMinute: number;
  locationId: number | null;
};

export type AvailabilitySlot = {
  startAt: string;
  endAt: string;
  startMinute: number;
  durationMinutes: number;
  locationId: number | null;
};

/** A slot enriched with the location shown in the UI. */
export type AvailabilitySlotView = AvailabilitySlot & {
  locationName: string | null;
  locationAddress: string | null;
};

export type AvailabilityDay = {
  date: string;
  slots: AvailabilitySlot[];
};

export type AvailabilityDayView = {
  date: string;
  slots: AvailabilitySlotView[];
};

/**
 * One entry in the date picker. Days without free times stay visible but are
 * disabled, and the state is also carried in the text shown next to the date.
 */
export type AvailabilityDateOption = {
  date: string;
  slotCount: number;
  disabled: boolean;
};

/** Summarizes availability days for the date strip in the booking form. */
export function toDateOptions(
  days: ReadonlyArray<{ date: string; slots: ReadonlyArray<unknown> }>,
): AvailabilityDateOption[] {
  return days.map((day) => ({
    date: day.date,
    slotCount: day.slots.length,
    disabled: day.slots.length === 0,
  }));
}

export type ComputeAvailabilityInput = {
  rules: AvailabilityRuleInput[];
  exceptions: AvailabilityExceptionInput[];
  /** UTC instants of already occupied 15-minute blocks, as ISO strings. */
  bookedSlotStarts: Iterable<string>;
  from: string;
  to: string;
  durationMinutes: number;
  now: Date;
};

/** ISO weekday for an Oslo calendar date: 1 = Monday, 7 = Sunday. */
export function getWeekdayForDate(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();

  return weekday === 0 ? 7 : weekday;
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));

  return next.toISOString().slice(0, 10);
}

/** Every date from `from` to `to`, inclusive, capped at `maxDays`. */
export function eachDate(from: string, to: string, maxDays = 62): string[] {
  const dates: string[] = [];
  let current = from;

  while (current <= to && dates.length < maxDays) {
    dates.push(current);
    current = addDays(current, 1);
  }

  return dates;
}

function isValidOnDate(rule: AvailabilityRuleInput, date: string): boolean {
  if (rule.validFrom && date < rule.validFrom) {
    return false;
  }

  if (rule.validTo && date > rule.validTo) {
    return false;
  }

  return true;
}

function subtractInterval(
  intervals: MinuteInterval[],
  startMinute: number,
  endMinute: number,
): MinuteInterval[] {
  const result: MinuteInterval[] = [];

  for (const interval of intervals) {
    if (endMinute <= interval.startMinute || startMinute >= interval.endMinute) {
      result.push(interval);
      continue;
    }

    if (startMinute > interval.startMinute) {
      result.push({
        ...interval,
        endMinute: Math.max(interval.startMinute, startMinute),
      });
    }

    if (endMinute < interval.endMinute) {
      result.push({
        ...interval,
        startMinute: Math.min(interval.endMinute, endMinute),
      });
    }
  }

  return result;
}

/**
 * Sorts, merges and clips intervals so no minute is offered twice. Closures
 * only affect the intervals that exist when they are applied.
 */
export function normalizeIntervals(
  intervals: MinuteInterval[],
): MinuteInterval[] {
  const sorted = intervals
    .map((interval) => ({
      startMinute: Math.max(0, interval.startMinute),
      endMinute: Math.min(24 * 60, interval.endMinute),
      locationId: interval.locationId,
    }))
    .filter((interval) => interval.endMinute > interval.startMinute)
    .sort(
      (a, b) =>
        a.startMinute - b.startMinute ||
        a.endMinute - b.endMinute ||
        (a.locationId ?? 0) - (b.locationId ?? 0),
    );

  const merged: MinuteInterval[] = [];

  for (const interval of sorted) {
    const last = merged[merged.length - 1];

    if (!last) {
      merged.push({ ...interval });
      continue;
    }

    if (interval.startMinute > last.endMinute) {
      merged.push({ ...interval });
      continue;
    }

    if (last.locationId === interval.locationId) {
      last.endMinute = Math.max(last.endMinute, interval.endMinute);
      continue;
    }

    // Different locations overlap. Keep the earlier interval and clip the
    // later one so the same minute is never offered twice.
    if (interval.endMinute <= last.endMinute) {
      continue;
    }

    merged.push({ ...interval, startMinute: last.endMinute });
  }

  return merged;
}

/** Weekly rules and single-day exceptions for one Oslo date. */
export function computeDayIntervals(
  date: string,
  rules: AvailabilityRuleInput[],
  exceptions: AvailabilityExceptionInput[],
): MinuteInterval[] {
  const weekday = getWeekdayForDate(date);
  const dayExceptions = exceptions.filter(
    (exception) => exception.date === date,
  );
  const closures = dayExceptions.filter((exception) => !exception.isAvailable);
  const additions = dayExceptions.filter((exception) => exception.isAvailable);
  const locationOverrides = additions.filter(
    (exception) =>
      exception.locationId !== null &&
      exception.startMinute === null &&
      exception.endMinute === null,
  );

  let intervals: MinuteInterval[] = rules
    .filter((rule) => rule.weekday === weekday && isValidOnDate(rule, date))
    .map((rule) => ({
      startMinute: rule.startMinute,
      endMinute: rule.endMinute,
      locationId: rule.locationId,
    }));

  const closedAllDay = closures.some(
    (closure) =>
      closure.startMinute === null || closure.endMinute === null,
  );

  if (closedAllDay) {
    intervals = [];
  } else {
    for (const closure of closures) {
      if (closure.startMinute === null || closure.endMinute === null) {
        continue;
      }

      intervals = subtractInterval(
        intervals,
        closure.startMinute,
        closure.endMinute,
      );
    }
  }

  // A location override moves every window for the day, including the weekly
  // rules, before extra windows are added with their own location.
  const override = locationOverrides.at(-1);

  if (override?.locationId != null) {
    intervals = intervals.map((interval) => ({
      ...interval,
      locationId: override.locationId,
    }));
  }

  for (const addition of additions) {
    if (addition.startMinute === null || addition.endMinute === null) {
      continue;
    }

    intervals.push({
      startMinute: addition.startMinute,
      endMinute: addition.endMinute,
      locationId: addition.locationId,
    });
  }

  return normalizeIntervals(intervals);
}

/**
 * The interval a booking fits completely inside, or null when the booking now
 * falls outside the advisor's availability. Used by the location sync and the
 * warning shown before an availability change leaves bookings behind.
 */
export function findIntervalForSlot(
  intervals: MinuteInterval[],
  startMinute: number,
  durationMinutes: number,
): MinuteInterval | null {
  const endMinute = startMinute + durationMinutes;

  return (
    normalizeIntervals(intervals).find(
      (interval) =>
        startMinute >= interval.startMinute && endMinute <= interval.endMinute,
    ) ?? null
  );
}

/**
 * Turns the intervals for a day into concrete slots. Windows are normalized
 * first, so adjacent and overlapping windows are merged for the same location
 * and no minute is offered twice.
 *
 * Offered start times are aligned to the booking length: `windowStart + n x
 * durationMinutes`. A slot is only offered when the whole appointment fits
 * inside the window and does not overlap an occupied 15-minute block.
 *
 * `startStepMinutes` defaults to the booking duration. The booking service
 * passes 15 instead, because a request may start anywhere on the 15-minute
 * grid as long as the whole appointment fits and is free.
 *
 * Slots that have already started are dropped. Non-existent wall-clock times
 * around the spring DST change are skipped, and ambiguous times around the
 * autumn change are de-duplicated by their UTC instant.
 */
export function generateSlotsForDay(
  date: string,
  intervals: MinuteInterval[],
  durationMinutes: number,
  bookedSlotStarts: Set<string>,
  now: Date,
  startStepMinutes: number = durationMinutes,
): AvailabilitySlot[] {
  const slots: AvailabilitySlot[] = [];
  const seenStarts = new Set<string>();
  const blocksPerSlot = durationMinutes / SLOT_MINUTES;
  const step = Math.max(SLOT_MINUTES, startStepMinutes);

  for (const interval of normalizeIntervals(intervals)) {
    for (
      let startMinute = interval.startMinute;
      startMinute + durationMinutes <= interval.endMinute;
      startMinute += step
    ) {
      let start: Date;

      try {
        start = osloDateTimeToUtc(date, startMinute);
      } catch {
        continue;
      }

      // Around the spring DST change some wall-clock times do not exist. The
      // converter resolves them to the next valid instant, which would move
      // the slot out of its window and out of order, so drop them instead.
      if (toOsloDateString(start) !== date) {
        continue;
      }

      const parts = getOsloParts(start);

      if (parts.hour * 60 + parts.minute !== startMinute) {
        continue;
      }

      if (start.getTime() <= now.getTime()) {
        continue;
      }

      const startAt = start.toISOString();

      if (seenStarts.has(startAt)) {
        continue;
      }

      let isOccupied = false;

      for (let block = 0; block < blocksPerSlot; block += 1) {
        const blockStart = new Date(
          start.getTime() + block * SLOT_MINUTES * 60 * 1000,
        ).toISOString();

        if (bookedSlotStarts.has(blockStart)) {
          isOccupied = true;
          break;
        }
      }

      if (isOccupied) {
        continue;
      }

      seenStarts.add(startAt);
      slots.push({
        startAt,
        endAt: new Date(
          start.getTime() + durationMinutes * 60 * 1000,
        ).toISOString(),
        startMinute,
        durationMinutes,
        locationId: interval.locationId,
      });
    }
  }

  return slots.sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
  );
}

/** Free time for a date range, grouped by Oslo calendar date. */
export function computeAvailability({
  rules,
  exceptions,
  bookedSlotStarts,
  from,
  to,
  durationMinutes,
  now,
}: ComputeAvailabilityInput): AvailabilityDay[] {
  const booked = new Set(bookedSlotStarts);
  const today = toOsloDateString(now);
  const firstDate = from < today ? today : from;

  return eachDate(firstDate, to).map((date) => {
    const intervals = computeDayIntervals(date, rules, exceptions);

    return {
      date,
      slots: generateSlotsForDay(
        date,
        intervals,
        durationMinutes,
        booked,
        now,
      ),
    };
  });
}

/**
 * Finds the exact slot a booking request points at, or null when the time is
 * not offered. Used by the booking service to validate the request server-side.
 *
 * Requests are accepted on the full 15-minute grid, so alignment only decides
 * which times the UI offers. Any free 15-minute start inside a window is valid.
 */
export function findAvailableSlot(
  date: string,
  startAt: string,
  durationMinutes: number,
  rules: AvailabilityRuleInput[],
  exceptions: AvailabilityExceptionInput[],
  bookedSlotStarts: Set<string>,
  now: Date,
): AvailabilitySlot | null {
  const intervals = computeDayIntervals(date, rules, exceptions);
  const slots = generateSlotsForDay(
    date,
    intervals,
    durationMinutes,
    bookedSlotStarts,
    now,
    SLOT_MINUTES,
  );

  return slots.find((slot) => slot.startAt === startAt) ?? null;
}
