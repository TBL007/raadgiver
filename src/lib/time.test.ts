import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatDate,
  formatTime,
  getIsoWeekday,
  getOsloParts,
  osloDateTimeToUtc,
  osloLocalToUtc,
  toOsloDateString,
} from "./time";

describe("osloLocalToUtc", () => {
  it("converts winter time with a one-hour offset", () => {
    const result = osloLocalToUtc(2026, 12, 8, 14, 30);

    assert.equal(result.toISOString(), "2026-12-08T13:30:00.000Z");
  });

  it("converts summer time with a two-hour offset", () => {
    const result = osloLocalToUtc(2026, 7, 1, 12, 0);

    assert.equal(result.toISOString(), "2026-07-01T10:00:00.000Z");
  });

  it("handles the spring DST change", () => {
    const beforeChange = osloDateTimeToUtc("2026-03-29", 1 * 60 + 30);
    const afterChange = osloDateTimeToUtc("2026-03-29", 3 * 60 + 30);

    assert.equal(beforeChange.toISOString(), "2026-03-29T00:30:00.000Z");
    assert.equal(afterChange.toISOString(), "2026-03-29T01:30:00.000Z");
  });

  it("handles the autumn DST change", () => {
    const beforeChange = osloDateTimeToUtc("2026-10-25", 1 * 60 + 30);
    const afterChange = osloDateTimeToUtc("2026-10-25", 4 * 60);

    assert.equal(beforeChange.toISOString(), "2026-10-24T23:30:00.000Z");
    assert.equal(afterChange.toISOString(), "2026-10-25T03:00:00.000Z");
  });

  it("round-trips Oslo wall-clock times", () => {
    const utc = osloDateTimeToUtc("2026-12-08", 14 * 60 + 30);
    const parts = getOsloParts(utc);

    assert.deepEqual(parts, {
      year: 2026,
      month: 12,
      day: 8,
      hour: 14,
      minute: 30,
      second: 0,
    });
  });

  it("rejects invalid input", () => {
    assert.throws(() => osloDateTimeToUtc("08.12.2026", 0));
    assert.throws(() => osloDateTimeToUtc("2026-12-08", 24 * 60));
    assert.throws(() => osloDateTimeToUtc("2026-12-08", -1));
  });
});

describe("Oslo formatting", () => {
  const winterInstant = new Date("2026-12-08T14:30:00.000Z");

  it("formats dates in nb-NO", () => {
    assert.equal(formatDate(winterInstant), "08.12.2026");
  });

  it("formats times in Europe/Oslo", () => {
    assert.equal(formatTime(winterInstant), "15:30");
  });

  it("returns the Oslo calendar date for database columns", () => {
    assert.equal(toOsloDateString(winterInstant), "2026-12-08");
  });

  it("returns ISO weekdays with Monday as 1", () => {
    assert.equal(getIsoWeekday(winterInstant), 2);
    assert.equal(getIsoWeekday(new Date("2026-12-13T12:00:00.000Z")), 7);
  });
});
