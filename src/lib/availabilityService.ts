import "server-only";
import { and, eq, gte, lt, ne } from "drizzle-orm";
import {
  advisor,
  availabilityException,
  availabilityRule,
  bookingSlot,
  location,
} from "@/db/schema";
import {
  addDays,
  computeAvailability,
  findAvailableSlot,
  type AvailabilityDay,
  type AvailabilityDayView,
  type AvailabilityExceptionInput,
  type AvailabilityRuleInput,
  type AvailabilitySlot,
  type AvailabilitySlotView,
} from "@/lib/availability";
import { db } from "@/lib/db";
import { osloDateTimeToUtc } from "@/lib/time";
import { getAdvisorCategory } from "@/lib/advisorService";

export type AvailabilityQuery = {
  advisorId: number;
  categoryId: number;
  from: string;
  to: string;
  durationMinutes: number;
  now?: Date;
};

async function loadRules(
  advisorId: number,
): Promise<AvailabilityRuleInput[]> {
  return db
    .select({
      weekday: availabilityRule.weekday,
      startMinute: availabilityRule.startMinute,
      endMinute: availabilityRule.endMinute,
      locationId: availabilityRule.locationId,
      validFrom: availabilityRule.validFrom,
      validTo: availabilityRule.validTo,
    })
    .from(availabilityRule)
    .where(
      and(
        eq(availabilityRule.advisorId, advisorId),
        eq(availabilityRule.active, true),
      ),
    );
}

async function loadExceptions(
  advisorId: number,
  from: string,
  to: string,
): Promise<AvailabilityExceptionInput[]> {
  return db
    .select({
      date: availabilityException.date,
      startMinute: availabilityException.startMinute,
      endMinute: availabilityException.endMinute,
      locationId: availabilityException.locationId,
      isAvailable: availabilityException.isAvailable,
    })
    .from(availabilityException)
    .where(
      and(
        eq(availabilityException.advisorId, advisorId),
        gte(availabilityException.date, from),
        lt(availabilityException.date, addDays(to, 1)),
      ),
    );
}

async function loadBookedStarts(
  advisorId: number,
  from: string,
  to: string,
  ignoreBookingId?: string,
): Promise<Set<string>> {
  const rangeStart = osloDateTimeToUtc(from, 0);
  const rangeEnd = osloDateTimeToUtc(addDays(to, 1), 0);

  const rows = await db
    .select({ slotStart: bookingSlot.slotStart })
    .from(bookingSlot)
    .where(
      and(
        eq(bookingSlot.advisorId, advisorId),
        gte(bookingSlot.slotStart, rangeStart),
        lt(bookingSlot.slotStart, rangeEnd),
        ignoreBookingId
          ? ne(bookingSlot.bookingId, ignoreBookingId)
          : undefined,
      ),
    );

  return new Set(rows.map((row) => row.slotStart.toISOString()));
}

async function loadLocationMap() {
  const rows = await db
    .select({
      id: location.id,
      name: location.name,
      address: location.address,
    })
    .from(location);

  return new Map(rows.map((row) => [row.id, row]));
}

async function isAdvisorActive(advisorId: number): Promise<boolean> {
  const rows = await db
    .select({ active: advisor.active })
    .from(advisor)
    .where(eq(advisor.id, advisorId))
    .limit(1);

  return rows[0]?.active ?? false;
}

function toView(
  days: AvailabilityDay[],
  locations: Awaited<ReturnType<typeof loadLocationMap>>,
): AvailabilityDayView[] {
  return days.map((day) => ({
    date: day.date,
    slots: day.slots.map((slot) => {
      const place = slot.locationId ? locations.get(slot.locationId) : undefined;

      return {
        ...slot,
        locationName: place?.name ?? null,
        locationAddress: place?.address ?? null,
      };
    }),
  }));
}

/** Free time for one advisor, grouped by Oslo calendar date. */
export async function getAdvisorAvailability({
  advisorId,
  categoryId,
  from,
  to,
  durationMinutes,
  now = new Date(),
}: AvailabilityQuery): Promise<AvailabilityDayView[]> {
  if (!(await isAdvisorActive(advisorId))) {
    return [];
  }

  if (!(await getAdvisorCategory(advisorId, categoryId))) {
    return [];
  }

  const [rules, exceptions, booked, locations] = await Promise.all([
    loadRules(advisorId),
    loadExceptions(advisorId, from, to),
    loadBookedStarts(advisorId, from, to),
    loadLocationMap(),
  ]);

  const days = computeAvailability({
    rules,
    exceptions,
    bookedSlotStarts: booked,
    from,
    to,
    durationMinutes,
    now,
  });

  return toView(days, locations);
}

/** The exact slot a booking request points at, including its location. */
export async function getBookableSlot(
  advisorId: number,
  date: string,
  startAt: string,
  durationMinutes: number,
  now = new Date(),
  ignoreBookingId?: string,
): Promise<AvailabilitySlotView | null> {
  if (!(await isAdvisorActive(advisorId))) {
    return null;
  }

  const [rules, exceptions, booked, locations] = await Promise.all([
    loadRules(advisorId),
    loadExceptions(advisorId, date, date),
    loadBookedStarts(advisorId, date, date, ignoreBookingId),
    loadLocationMap(),
  ]);

  const slot = findAvailableSlot(
    date,
    startAt,
    durationMinutes,
    rules,
    exceptions,
    booked,
    now,
  );

  if (!slot) {
    return null;
  }

  const place = slot.locationId ? locations.get(slot.locationId) : undefined;

  return {
    ...slot,
    locationName: place?.name ?? null,
    locationAddress: place?.address ?? null,
  };
}

/**
 * The same slot, but computed without occupied blocks. Used to tell "this time
 * is outside the advisor's availability" apart from "someone just booked it".
 */
export async function getOfferedSlot(
  advisorId: number,
  date: string,
  startAt: string,
  durationMinutes: number,
  now = new Date(),
): Promise<AvailabilitySlot | null> {
  if (!(await isAdvisorActive(advisorId))) {
    return null;
  }

  const [rules, exceptions] = await Promise.all([
    loadRules(advisorId),
    loadExceptions(advisorId, date, date),
  ]);

  return findAvailableSlot(
    date,
    startAt,
    durationMinutes,
    rules,
    exceptions,
    new Set(),
    now,
  );
}

/** First rule location, used when an extra-availability exception has none. */
export async function getFallbackLocationId(
  advisorId: number,
): Promise<number | null> {
  const rows = await db
    .select({ locationId: availabilityRule.locationId })
    .from(availabilityRule)
    .where(
      and(
        eq(availabilityRule.advisorId, advisorId),
        eq(availabilityRule.active, true),
      ),
    )
    .limit(1);

  return rows[0]?.locationId ?? null;
}
