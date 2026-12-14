import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeAvailability,
  computeDayIntervals,
  findAvailableSlot,
  findIntervalForSlot,
  generateSlotsForDay,
  toDateOptions,
  type AvailabilityExceptionInput,
  type AvailabilityRuleInput,
} from "./availability";
import { toOsloDateString } from "./time";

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

  it("aligns offered start times to the chosen length", () => {
    const window = { startMinute: 9 * 60, endMinute: 12 * 60, locationId: 1 };
    const slotsFor = (durationMinutes: number) =>
      generateSlotsForDay(monday, [window], durationMinutes, new Set(), now).map(
        (slot) => slot.startMinute,
      );

    assert.deepEqual(slotsFor(30), [
      9 * 60,
      9 * 60 + 30,
      10 * 60,
      10 * 60 + 30,
      11 * 60,
      11 * 60 + 30,
    ]);
    assert.deepEqual(slotsFor(45), [
      9 * 60,
      9 * 60 + 45,
      10 * 60 + 30,
      11 * 60 + 15,
    ]);
    assert.equal(slotsFor(15).length, 12);
    assert.equal(slotsFor(15)[1], 9 * 60 + 15);
    assert.equal(
      generateSlotsForDay(monday, [window], 45, new Set(), now)[0]
        ?.durationMinutes,
      45,
    );
  });

  it("merges adjacent windows before aligning the start times", () => {
    const slots = generateSlotsForDay(
      monday,
      [
        { startMinute: 9 * 60, endMinute: 10 * 60, locationId: 1 },
        { startMinute: 10 * 60, endMinute: 11 * 60 + 30, locationId: 1 },
      ],
      45,
      new Set(),
      now,
    );

    assert.deepEqual(
      slots.map((slot) => slot.startMinute),
      [9 * 60, 9 * 60 + 45, 10 * 60 + 30],
    );
  });

  it("excludes windows that are shorter than the appointment", () => {
    const slots = generateSlotsForDay(
      monday,
      [{ startMinute: 9 * 60, endMinute: 9 * 60 + 40, locationId: 1 }],
      45,
      new Set(),
      now,
    );

    assert.deepEqual(slots, []);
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

  it("skips every slot that overlaps an occupied block", () => {
    // 09:45 in Oslo (winter time) is 08:45 UTC.
    const slots = generateSlotsForDay(
      monday,
      [{ startMinute: 9 * 60, endMinute: 12 * 60, locationId: 1 }],
      45,
      new Set(["2026-12-07T08:45:00.000Z"]),
      now,
    );

    assert.deepEqual(
      slots.map((slot) => slot.startMinute),
      [9 * 60, 10 * 60 + 30, 11 * 60 + 15],
    );
  });

  it("accepts any free 15-minute start when validating a request", () => {
    const rules = [rule({ startMinute: 9 * 60, endMinute: 12 * 60 })];

    // 09:15 is not offered for a 45-minute appointment, but it is a valid
    // request because the whole appointment fits inside the window.
    const found = findAvailableSlot(
      monday,
      "2026-12-07T08:15:00.000Z",
      45,
      rules,
      [],
      new Set(),
      now,
    );

    assert.ok(found);
    assert.equal(found.startMinute, 9 * 60 + 15);
  });

  it("keeps every slot on its own Oslo date across DST changes", () => {
    // Both dates are Sundays. The spring change skips 02:00-02:59 and the
    // autumn change repeats it, so a naive UTC grouping would shift days.
    for (const date of ["2026-03-29", "2026-10-25"]) {
      const days = computeAvailability({
        rules: [rule({ weekday: 7, startMinute: 1 * 60, endMinute: 4 * 60 })],
        exceptions: [],
        bookedSlotStarts: [],
        from: date,
        to: date,
        durationMinutes: 30,
        now: new Date("2026-01-01T00:00:00.000Z"),
      });

      assert.equal(days.length, 1);
      assert.deepEqual(days[0]?.date, date);
      assert.ok((days[0]?.slots.length ?? 0) > 0);

      for (const slot of days[0]?.slots ?? []) {
        assert.equal(toOsloDateString(new Date(slot.startAt)), date);
      }

      const starts = (days[0]?.slots ?? []).map((slot) => slot.startAt);
      assert.equal(new Set(starts).size, starts.length);
    }
  });

  it("marks days without free times as disabled", () => {
    const options = toDateOptions([
      { date: monday, slots: [{ startAt: "2026-12-07T08:00:00.000Z" }] },
      { date: "2026-12-08", slots: [] },
    ]);

    assert.deepEqual(options, [
      { date: monday, slotCount: 1, disabled: false },
      { date: "2026-12-08", slotCount: 0, disabled: true },
    ]);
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

describe("booking impact of an availability change", () => {
  it("keeps a booking that still fits inside the weekly rule", () => {
    const intervals = computeDayIntervals(monday, [rule()], []);

    assert.ok(findIntervalForSlot(intervals, 9 * 60 + 30, 30));
  });

  it("reports a booking as affected when a closure covers its start", () => {
    const intervals = computeDayIntervals(
      monday,
      [rule()],
      [exception({ startMinute: 10 * 60, endMinute: 11 * 60 })],
    );

    assert.equal(findIntervalForSlot(intervals, 10 * 60, 30), null);
  });

  it("reports a booking as affected when the remaining window is too short", () => {
    const intervals = computeDayIntervals(
      monday,
      [rule({ startMinute: 9 * 60, endMinute: 10 * 60 })],
      [],
    );

    assert.equal(findIntervalForSlot(intervals, 9 * 60 + 30, 45), null);
  });

  it("keeps the booking when only the location is overridden", () => {
    const intervals = computeDayIntervals(
      monday,
      [rule()],
      [exception({ locationId: 2, isAvailable: true })],
    );
    const interval = findIntervalForSlot(intervals, 9 * 60, 30);

    assert.ok(interval);
    assert.equal(interval.locationId, 2);
  });
});
