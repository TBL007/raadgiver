import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeAvailability,
  computeDayIntervals,
  findAvailableSlot,
  generateSlotsForDay,
  type AvailabilityExceptionInput,
  type AvailabilityRuleInput,
} from "./availability";

const monday = "2026-12-07";
const now = new Date("2026-12-01T00:00:00.000Z");

function rule(overrides: Partial<AvailabilityRuleInput> = {}): AvailabilityRuleInput {
  return {
    weekday: 1,
    startMinute: 9 * 60,
    endMinute: 11 * 60,
    locationId: 1,
    validFrom: null,
    validTo: null,
    ...overrides,
  };
}

function exception(
  overrides: Partial<AvailabilityExceptionInput> = {},
): AvailabilityExceptionInput {
  return {
    date: monday,
    startMinute: null,
    endMinute: null,
    locationId: null,
    isAvailable: false,
    ...overrides,
  };
}

describe("weekly availability", () => {
  it("offers slots only on the rule's weekday", () => {
    const days = computeAvailability({
      rules: [rule()],
      exceptions: [],
      bookedSlotStarts: [],
      from: monday,
      to: "2026-12-09",
      durationMinutes: 30,
      now,
    });

    const byDate = new Map(days.map((day) => [day.date, day.slots.length]));

    assert.ok((byDate.get(monday) ?? 0) > 0);
    assert.equal(byDate.get("2026-12-08"), 0);
    assert.equal(byDate.get("2026-12-09"), 0);
  });

  it("starts on the 15-minute grid and respects the chosen duration", () => {
    const [day] = computeAvailability({
      rules: [rule({ startMinute: 9 * 60, endMinute: 10 * 60 })],
      exceptions: [],
      bookedSlotStarts: [],
      from: monday,
      to: monday,
      durationMinutes: 45,
      now,
    });

    assert.deepEqual(
      day.slots.map((slot) => slot.startMinute),
      [9 * 60, 9 * 60 + 15],
    );
    assert.equal(day.slots[0]?.durationMinutes, 45);
  });

  it("drops a rule outside its validFrom and validTo window", () => {
    const days = computeAvailability({
      rules: [rule({ validFrom: "2026-12-14", validTo: "2026-12-20" })],
      exceptions: [],
      bookedSlotStarts: [],
      from: monday,
      to: "2026-12-21",
      durationMinutes: 30,
      now,
    });

    const withSlots = days.filter((day) => day.slots.length > 0);

    assert.deepEqual(
      withSlots.map((day) => day.date),
      ["2026-12-14"],
    );
  });

  it("subtracts a partial closure from the weekly rule", () => {
    const intervals = computeDayIntervals(
      monday,
      [rule({ startMinute: 9 * 60, endMinute: 12 * 60 })],
      [exception({ startMinute: 10 * 60, endMinute: 11 * 60 })],
    );

    assert.deepEqual(intervals, [
      { startMinute: 9 * 60, endMinute: 10 * 60, locationId: 1 },
      { startMinute: 11 * 60, endMinute: 12 * 60, locationId: 1 },
    ]);
  });

  it("closes the whole day and can add extra time back", () => {
    const closed = computeDayIntervals(monday, [rule()], [exception()]);

    assert.deepEqual(closed, []);

    const reopened = computeDayIntervals(monday, [rule()], [
      exception(),
      exception({
        isAvailable: true,
        startMinute: 13 * 60,
        endMinute: 14 * 60,
        locationId: 2,
      }),
    ]);

    assert.deepEqual(reopened, [
      { startMinute: 13 * 60, endMinute: 14 * 60, locationId: 2 },
    ]);
  });
});

describe("slot generation", () => {
  it("skips slots that overlap an existing booking block", () => {
    const slots = generateSlotsForDay(
      monday,
      [{ startMinute: 9 * 60, endMinute: 11 * 60, locationId: 1 }],
      30,
      new Set(["2026-12-07T08:00:00.000Z"]),
      now,
    );

    const starts = slots.map((slot) => slot.startMinute);

    assert.ok(!starts.includes(9 * 60));
    assert.ok(starts.includes(9 * 60 + 30));
  });

  it("drops slots that have already started", () => {
    const lateNow = new Date("2026-12-07T09:15:00.000Z");
    const slots = generateSlotsForDay(
      monday,
      [{ startMinute: 9 * 60, endMinute: 11 * 60, locationId: 1 }],
      30,
      new Set(),
      lateNow,
    );

    assert.deepEqual(
      slots.map((slot) => slot.startMinute),
      [10 * 60 + 30],
    );
  });

  it("handles the spring DST change without duplicates", () => {
    const slotDate = "2026-03-29";
    const slots = generateSlotsForDay(
      slotDate,
      [{ startMinute: 1 * 60, endMinute: 4 * 60, locationId: 1 }],
      30,
      new Set(),
      new Date("2026-01-01T00:00:00.000Z"),
    );

    const starts = slots.map((slot) => slot.startAt);

    assert.equal(new Set(starts).size, starts.length);
    assert.ok(starts.includes("2026-03-29T00:00:00.000Z"));
    assert.ok(starts.includes("2026-03-29T01:00:00.000Z"));
  });

  it("finds a valid slot for a booking request and rejects a closed one", () => {
    const rules = [rule({ startMinute: 9 * 60, endMinute: 11 * 60 })];

    const found = findAvailableSlot(
      monday,
      "2026-12-07T08:00:00.000Z",
      30,
      rules,
      [],
      new Set(),
      now,
    );
    assert.ok(found);

    const rejected = findAvailableSlot(
      monday,
      "2026-12-07T10:30:00.000Z",
      30,
      rules,
      [],
      new Set(),
      now,
    );
    assert.equal(rejected, null);
  });
});
