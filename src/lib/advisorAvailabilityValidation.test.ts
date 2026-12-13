import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  exceptionRequestSchema,
  ruleRequestSchema,
} from "./advisorAvailabilityValidation";

describe("ruleRequestSchema", () => {
  it("accepts a valid weekly rule and defaults to active", () => {
    const parsed = ruleRequestSchema.safeParse({
      weekday: 1,
      startMinute: 9 * 60,
      endMinute: 15 * 60,
      locationId: 1,
    });

    assert.equal(parsed.success, true);

    if (parsed.success) {
      assert.equal(parsed.data.active, true);
      assert.equal(parsed.data.validFrom, undefined);
    }
  });

  it("rejects an end time before the start time", () => {
    const parsed = ruleRequestSchema.safeParse({
      weekday: 1,
      startMinute: 15 * 60,
      endMinute: 9 * 60,
      locationId: 1,
    });

    assert.equal(parsed.success, false);

    if (!parsed.success) {
      assert.match(
        parsed.error.issues.map((issue) => issue.message).join(" "),
        /Sluttiden må være etter starttiden/,
      );
    }
  });

  it("rejects times outside the 15-minute grid", () => {
    const parsed = ruleRequestSchema.safeParse({
      weekday: 1,
      startMinute: 9 * 60 + 5,
      endMinute: 15 * 60,
      locationId: 1,
    });

    assert.equal(parsed.success, false);
  });

  it("rejects a validity range that ends before it starts", () => {
    const parsed = ruleRequestSchema.safeParse({
      weekday: 1,
      startMinute: 9 * 60,
      endMinute: 15 * 60,
      locationId: 1,
      validFrom: "2026-12-10",
      validTo: "2026-12-01",
    });

    assert.equal(parsed.success, false);
  });
});

describe("exceptionRequestSchema", () => {
  it("accepts a whole-day closure without times or location", () => {
    const parsed = exceptionRequestSchema.safeParse({
      date: "2026-12-24",
      type: "blocked",
    });

    assert.equal(parsed.success, true);
  });

  it("accepts a closure with a time range", () => {
    const parsed = exceptionRequestSchema.safeParse({
      date: "2026-12-24",
      type: "blocked",
      startMinute: 12 * 60,
      endMinute: 14 * 60,
    });

    assert.equal(parsed.success, true);
  });

  it("rejects a closure with only one of start and end", () => {
    const parsed = exceptionRequestSchema.safeParse({
      date: "2026-12-24",
      type: "blocked",
      startMinute: 12 * 60,
    });

    assert.equal(parsed.success, false);
  });

  it("requires a location for extra time", () => {
    const missing = exceptionRequestSchema.safeParse({
      date: "2026-12-24",
      type: "extra",
      startMinute: 16 * 60,
      endMinute: 18 * 60,
    });
    const complete = exceptionRequestSchema.safeParse({
      date: "2026-12-24",
      type: "extra",
      startMinute: 16 * 60,
      endMinute: 18 * 60,
      locationId: 1,
    });

    assert.equal(missing.success, false);
    assert.equal(complete.success, true);
  });

  it("rejects times on a whole-day location override", () => {
    const parsed = exceptionRequestSchema.safeParse({
      date: "2026-12-24",
      type: "locationOverride",
      startMinute: 9 * 60,
      endMinute: 15 * 60,
      locationId: 1,
    });

    assert.equal(parsed.success, false);
  });

  it("requires a location for a whole-day location override", () => {
    const parsed = exceptionRequestSchema.safeParse({
      date: "2026-12-24",
      type: "locationOverride",
    });

    assert.equal(parsed.success, false);
  });

  it("accepts a location override without times", () => {
    const parsed = exceptionRequestSchema.safeParse({
      date: "2026-12-24",
      type: "locationOverride",
      locationId: 1,
    });

    assert.equal(parsed.success, true);
  });
});
