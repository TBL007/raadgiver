import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_CANCEL_DEADLINE_HOURS,
  MANAGE_LINK_VALID_DAYS_AFTER_END,
  canManageBooking,
  getCancelDeadlineHours,
  isManageTokenExpired,
  resolveBookingState,
} from "./bookingState";

const now = new Date("2026-12-08T10:00:00.000Z");
const soon = new Date("2026-12-08T12:00:00.000Z");
const later = new Date("2026-12-08T14:00:00.000Z");
const dayMs = 24 * 60 * 60 * 1000;

function stateFor(
  overrides: Partial<Parameters<typeof resolveBookingState>[0]> = {},
) {
  return resolveBookingState({
    status: "booked",
    startAt: new Date(now.getTime() + dayMs),
    endAt: new Date(now.getTime() + dayMs + 30 * 60 * 1000),
    isReplaced: false,
    now,
    ...overrides,
  });
}

describe("resolveBookingState", () => {
  it("marks a future booking as upcoming outside the deadline", () => {
    assert.equal(stateFor(), "upcoming");
  });

  it("locks the booking exactly at the deadline", () => {
    assert.equal(
      stateFor({ startAt: soon, endAt: later, cancelDeadlineHours: 2 }),
      "locked",
    );
  });

  it("locks the booking inside the deadline", () => {
    assert.equal(
      stateFor({
        startAt: new Date(now.getTime() + 30 * 60 * 1000),
        endAt: new Date(now.getTime() + 60 * 60 * 1000),
      }),
      "locked",
    );
  });

  it("reports both cancellation statuses as cancelled", () => {
    assert.equal(stateFor({ status: "cancelledByStudent" }), "cancelled");
    assert.equal(stateFor({ status: "cancelledByAdvisor" }), "cancelled");
  });

  it("reports an advisor-marked booking as completed, also when the student did not show up", () => {
    assert.equal(stateFor({ status: "completed" }), "completed");
    assert.equal(stateFor({ status: "noShow" }), "completed");
  });

  it("reports a replaced booking as replaced even if it is cancelled", () => {
    assert.equal(stateFor({ status: "cancelledByStudent", isReplaced: true }), "replaced");
  });

  it("reports a booking that already ended as completed", () => {
    assert.equal(
      stateFor({
        startAt: new Date(now.getTime() - 60 * 60 * 1000),
        endAt: now,
      }),
      "completed",
    );
  });

  it("hides the link seven days after the booking ended", () => {
    const expiredEnd = new Date(
      now.getTime() - MANAGE_LINK_VALID_DAYS_AFTER_END * dayMs - 1,
    );

    assert.equal(
      stateFor({ startAt: new Date(expiredEnd.getTime() - 30 * 60 * 1000), endAt: expiredEnd }),
      null,
    );
  });

  it("keeps the link valid exactly seven days after the booking ended", () => {
    const end = new Date(now.getTime() - MANAGE_LINK_VALID_DAYS_AFTER_END * dayMs);

    assert.equal(isManageTokenExpired(end, now), false);
  });
});

describe("canManageBooking", () => {
  it("only allows changes while the booking is upcoming", () => {
    assert.equal(canManageBooking("upcoming"), true);
    assert.equal(canManageBooking("locked"), false);
    assert.equal(canManageBooking("cancelled"), false);
    assert.equal(canManageBooking("replaced"), false);
    assert.equal(canManageBooking("completed"), false);
  });
});

describe("getCancelDeadlineHours", () => {
  it("falls back to two hours when the variable is unset", () => {
    const previous = process.env.CANCEL_DEADLINE_HOURS;
    delete process.env.CANCEL_DEADLINE_HOURS;

    try {
      assert.equal(getCancelDeadlineHours(), DEFAULT_CANCEL_DEADLINE_HOURS);
    } finally {
      if (previous !== undefined) {
        process.env.CANCEL_DEADLINE_HOURS = previous;
      }
    }
  });

  it("reads a configured deadline", () => {
    const previous = process.env.CANCEL_DEADLINE_HOURS;
    process.env.CANCEL_DEADLINE_HOURS = "24";

    try {
      assert.equal(getCancelDeadlineHours(), 24);
    } finally {
      if (previous === undefined) {
        delete process.env.CANCEL_DEADLINE_HOURS;
      } else {
        process.env.CANCEL_DEADLINE_HOURS = previous;
      }
    }
  });

  it("ignores invalid values", () => {
    const previous = process.env.CANCEL_DEADLINE_HOURS;
    process.env.CANCEL_DEADLINE_HOURS = "senere";

    try {
      assert.equal(getCancelDeadlineHours(), DEFAULT_CANCEL_DEADLINE_HOURS);
    } finally {
      if (previous === undefined) {
        delete process.env.CANCEL_DEADLINE_HOURS;
      } else {
        process.env.CANCEL_DEADLINE_HOURS = previous;
      }
    }
  });
});
