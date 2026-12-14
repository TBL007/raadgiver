import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import {
  availabilityException,
  availabilityRule,
  booking,
  location,
} from "@/db/schema";
import { computeDayIntervals, findIntervalForSlot } from "@/lib/availability";
import { db } from "@/lib/db";
import { enqueueEmail, triggerOutbox } from "@/lib/outbox";
import { getOsloParts, toOsloDateString } from "@/lib/time";

export type LocationSyncResult = {
  checked: number;
  updated: number;
  queued: number;
};

/**
 * Recomputes the applicable location for every future booked booking of the
 * advisor from their current weekly rules and exceptions. A changed booking
 * gets the new location, one more calendar sequence and a `locationChanged`
 * email for the student, unless one is already pending.
 *
 * Reads the tables directly instead of the advisor services so both the
 * availability and the location services can call it without a cycle.
 */
export async function reconcileBookingLocations(
  advisorId: number,
  options: { now?: Date } = {},
): Promise<LocationSyncResult> {
  const now = options.now ?? new Date();

  const [rules, exceptions, bookings, locations] = await Promise.all([
    db
      .select()
      .from(availabilityRule)
      .where(eq(availabilityRule.advisorId, advisorId)),
    db
      .select()
      .from(availabilityException)
      .where(eq(availabilityException.advisorId, advisorId)),
    db
      .select({
        id: booking.id,
        startAt: booking.startAt,
        durationMinutes: booking.durationMinutes,
        locationId: booking.locationId,
        studentEmail: booking.studentEmail,
      })
      .from(booking)
      .where(
        and(
          eq(booking.advisorId, advisorId),
          eq(booking.status, "booked"),
          gte(booking.startAt, now),
        ),
      ),
    db
      .select({
        id: location.id,
        name: location.name,
        address: location.address,
      })
      .from(location),
  ]);

  const locationById = new Map(locations.map((item) => [item.id, item]));

  const ruleInputs = rules
    .filter((rule) => rule.active)
    .map((rule) => ({
      weekday: rule.weekday,
      startMinute: rule.startMinute,
      endMinute: rule.endMinute,
      locationId: rule.locationId,
      validFrom: rule.validFrom,
      validTo: rule.validTo,
    }));

  const exceptionInputs = exceptions.map((exception) => ({
    date: exception.date,
    startMinute: exception.startMinute,
    endMinute: exception.endMinute,
    locationId: exception.locationId,
    isAvailable: exception.type !== "blocked",
  }));

  let updated = 0;
  let queued = 0;

  await db.transaction(async (tx) => {
    for (const item of bookings) {
      const date = toOsloDateString(item.startAt);
      const parts = getOsloParts(item.startAt);
      const intervals = computeDayIntervals(date, ruleInputs, exceptionInputs);
      const interval = findIntervalForSlot(
        intervals,
        parts.hour * 60 + parts.minute,
        item.durationMinutes,
      );

      if (!interval || interval.locationId === null) {
        continue;
      }

      if (interval.locationId === item.locationId) {
        continue;
      }

      const target = locationById.get(interval.locationId);

      if (!target) {
        continue;
      }

      await tx
        .update(booking)
        .set({
          locationId: target.id,
          locationName: target.name,
          locationAddress: target.address,
          sequence: sql`${booking.sequence} + 1`,
        })
        .where(eq(booking.id, item.id));

      updated += 1;

      const inserted = await enqueueEmail(
        {
          bookingId: item.id,
          type: "locationChanged",
          toEmail: item.studentEmail,
          sendAfter: now,
        },
        tx,
      );

      if (inserted) {
        queued += 1;
      }
    }
  });

  if (updated > 0) {
    triggerOutbox();
  }

  return { checked: bookings.length, updated, queued };
}

/**
 * Runs the sync for every advisor who uses the location: rules, exceptions and
 * future bookings all count, because a location change can affect any of them.
 */
export async function reconcileLocationForAllAdvisors(
  locationId: number,
  options: { now?: Date } = {},
): Promise<void> {
  const now = options.now ?? new Date();

  const [ruleRows, exceptionRows, bookingRows] = await Promise.all([
    db
      .selectDistinct({ advisorId: availabilityRule.advisorId })
      .from(availabilityRule)
      .where(eq(availabilityRule.locationId, locationId)),
    db
      .selectDistinct({ advisorId: availabilityException.advisorId })
      .from(availabilityException)
      .where(eq(availabilityException.locationId, locationId)),
    db
      .selectDistinct({ advisorId: booking.advisorId })
      .from(booking)
      .where(
        and(
          eq(booking.locationId, locationId),
          eq(booking.status, "booked"),
          gte(booking.startAt, now),
        ),
      ),
  ]);

  const advisorIds = new Set<number>([
    ...ruleRows.map((row) => row.advisorId),
    ...exceptionRows.map((row) => row.advisorId),
    ...bookingRows.map((row) => row.advisorId),
  ]);

  for (const advisorId of advisorIds) {
    await reconcileBookingLocations(advisorId, options);
  }
}
