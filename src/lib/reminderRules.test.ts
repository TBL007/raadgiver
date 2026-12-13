import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MIN_REMINDER_NOTICE_MS,
  REMINDER_LEAD_MS,
  getReminderSendAfter,
  isEligibleForMissedReminder,
} from "./reminderRules";

const now = new Date("2026-12-08T10:00:00.000Z");
const hour = 60 * 60 * 1000;

describe("getReminderSendAfter", () => {
  it("sends 24 hours before a booking that is far enough ahead", () => {
    const startAt = new Date(now.getTime() + 48 * hour);
    const sendAfter = getReminderSendAfter(startAt, now);

    assert.equal(sendAfter?.getTime(), startAt.getTime() - REMINDER_LEAD_MS);
  });

  it("keeps a booking exactly 25 hours ahead", () => {
    const startAt = new Date(now.getTime() + 25 * hour);
    const sendAfter = getReminderSendAfter(startAt, now);

    assert.equal(sendAfter?.getTime(), now.getTime() + MIN_REMINDER_NOTICE_MS);
  });

  it("creates no reminder for a booking less than 25 hours ahead", () => {
    assert.equal(
      getReminderSendAfter(new Date(now.getTime() + 24.5 * hour), now),
      null,
    );
    assert.equal(
      getReminderSendAfter(new Date(now.getTime() + 12 * hour), now),
      null,
    );
  });

  it("creates no reminder for a time that already started", () => {
    assert.equal(getReminderSendAfter(new Date(now.getTime() - hour), now), null);
  });
});

describe("isEligibleForMissedReminder", () => {
  const base = {
    startAt: new Date(now.getTime() + 12 * hour),
    createdAt: new Date(now.getTime() - 30 * hour),
    reminderSentAt: null,
    hasReminderRow: false,
    now,
  };

  it("picks up a booking created early enough to deserve a reminder", () => {
    assert.equal(isEligibleForMissedReminder(base), true);
  });

  it("ignores a booking created less than 25 hours before it starts", () => {
    assert.equal(
      isEligibleForMissedReminder({
        ...base,
        createdAt: new Date(base.startAt.getTime() - 24 * hour),
      }),
      false,
    );
  });

  it("ignores bookings more than 24 hours ahead", () => {
    assert.equal(
      isEligibleForMissedReminder({
        ...base,
        startAt: new Date(now.getTime() + 30 * hour),
      }),
      false,
    );
  });

  it("ignores bookings that already started", () => {
    assert.equal(
      isEligibleForMissedReminder({
        ...base,
        startAt: new Date(now.getTime() - hour),
      }),
      false,
    );
  });

  it("ignores bookings that already have a reminder or were reminded", () => {
    assert.equal(
      isEligibleForMissedReminder({ ...base, hasReminderRow: true }),
      false,
    );
    assert.equal(
      isEligibleForMissedReminder({ ...base, reminderSentAt: now }),
      false,
    );
  });
});
