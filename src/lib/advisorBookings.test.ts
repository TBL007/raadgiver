import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bookingStatusLabel,
  canCancelBooking,
  canMarkStatus,
  canSendReminder,
  categoryOptions,
  filterAdvisorBookings,
  isBookingUpcoming,
  sortAdvisorBookings,
  type AdvisorBookingRecord,
} from "./advisorBookings";

const now = new Date("2026-12-10T10:00:00.000Z");
const later = new Date("2026-12-11T10:00:00.000Z");
const earlier = new Date("2026-12-09T10:00:00.000Z");

function record(
  overrides: Partial<AdvisorBookingRecord> = {},
): AdvisorBookingRecord {
  return {
    id: "0b7c2d6e-6f4c-4c1e-9d0f-8c5f5a1f2b3c",
    studentName: "Kari Elev",
    studentEmail: "kari@example.test",
    startAt: later.toISOString(),
    endAt: new Date(later.getTime() + 30 * 60 * 1000).toISOString(),
    durationMinutes: 30,
    categoryName: "Studieveiledning",
    locationName: "Hamar – Storgata 10",
    locationAddress: "Storgata 10, 2317 Hamar",
    status: "booked",
    reason: "Jeg vil vite mer om studier i utlandet.",
    createdAt: new Date("2026-12-01T09:00:00.000Z").toISOString(),
    sequence: 0,
    ...overrides,
  };
}

const state = {
  query: "",
  category: "all",
  status: "all" as const,
  period: "upcoming" as const,
};

describe("filterAdvisorBookings", () => {
  it("keeps upcoming bookings and drops past ones in the upcoming period", () => {
    const bookings = [
      record({ id: "a", startAt: later.toISOString() }),
      record({ id: "b", startAt: earlier.toISOString() }),
    ];

    const result = filterAdvisorBookings(bookings, state, now);

    assert.deepEqual(
      result.map((booking) => booking.id),
      ["a"],
    );
  });

  it("keeps only past bookings in the previous period", () => {
    const bookings = [
      record({ id: "a", startAt: later.toISOString() }),
      record({ id: "b", startAt: earlier.toISOString() }),
    ];

    const result = filterAdvisorBookings(
      bookings,
      { ...state, period: "previous" },
      now,
    );

    assert.deepEqual(
      result.map((booking) => booking.id),
      ["b"],
    );
  });

  it("searches name, email and reason without caring about Norwegian letters", () => {
    const bookings = [
      record({ id: "a", studentName: "Kari Elev" }),
      record({
        id: "b",
        studentName: "Ola Nordmann",
        studentEmail: "ola@example.test",
        reason: "Spørsmål om søknad",
      }),
    ];

    assert.deepEqual(
      filterAdvisorBookings(bookings, { ...state, query: "kari" }, now).map(
        (booking) => booking.id,
      ),
      ["a"],
    );
    assert.deepEqual(
      filterAdvisorBookings(bookings, { ...state, query: "ola@example" }, now).map(
        (booking) => booking.id,
      ),
      ["b"],
    );
    assert.deepEqual(
      filterAdvisorBookings(bookings, { ...state, query: "sporsmal" }, now).map(
        (booking) => booking.id,
      ),
      ["b"],
    );
  });

  it("filters by category and status", () => {
    const bookings = [
      record({ id: "a", categoryName: "Studieveiledning" }),
      record({ id: "b", categoryName: "Karriere", status: "completed" }),
    ];

    assert.deepEqual(
      filterAdvisorBookings(
        bookings,
        { ...state, category: "Karriere" },
        now,
      ).map((booking) => booking.id),
      ["b"],
    );
    assert.deepEqual(
      filterAdvisorBookings(
        bookings,
        { ...state, status: "completed" },
        now,
      ).map((booking) => booking.id),
      ["b"],
    );
  });
});

describe("sortAdvisorBookings", () => {
  it("sorts by start time in both directions without mutating the input", () => {
    const bookings = [
      record({ id: "a", startAt: later.toISOString() }),
      record({ id: "b", startAt: earlier.toISOString() }),
    ];
    const original = [...bookings];

    const ascending = sortAdvisorBookings(bookings, "startAt", "ascending");
    const descending = sortAdvisorBookings(bookings, "startAt", "descending");

    assert.deepEqual(
      ascending.map((booking) => booking.id),
      ["b", "a"],
    );
    assert.deepEqual(
      descending.map((booking) => booking.id),
      ["a", "b"],
    );
    assert.deepEqual(bookings, original);
  });

  it("sorts Norwegian names with locale collation", () => {
    const bookings = [
      record({ id: "a", studentName: "Åse" }),
      record({ id: "b", studentName: "Bjørn" }),
    ];

    assert.deepEqual(
      sortAdvisorBookings(bookings, "studentName", "ascending").map(
        (booking) => booking.id,
      ),
      ["b", "a"],
    );
  });
});

describe("booking action rules", () => {
  it("only cancels a booking that is still booked", () => {
    assert.equal(canCancelBooking(record({ status: "booked" })), true);
    assert.equal(canCancelBooking(record({ status: "completed" })), false);
    assert.equal(canCancelBooking(record({ status: "noShow" })), false);
    assert.equal(
      canCancelBooking(record({ status: "cancelledByAdvisor" })),
      false,
    );
  });

  it("only reminds about upcoming booked times", () => {
    assert.equal(canSendReminder(record(), now), true);
    assert.equal(
      canSendReminder(record({ startAt: earlier.toISOString() }), now),
      false,
    );
    assert.equal(canSendReminder(record({ status: "completed" }), now), false);
  });

  it("only marks a status after the start time", () => {
    assert.equal(canMarkStatus(record(), now), false);
    assert.equal(
      canMarkStatus(record({ startAt: earlier.toISOString() }), now),
      true,
    );
    assert.equal(
      canMarkStatus(
        record({ startAt: earlier.toISOString(), status: "noShow" }),
        now,
      ),
      false,
    );
  });

  it("treats the start instant as upcoming", () => {
    assert.equal(isBookingUpcoming(record({ startAt: now.toISOString() }), now), true);
  });
});

describe("list helpers", () => {
  it("lists unique category names in Norwegian order", () => {
    const bookings = [
      record({ categoryName: "Karriere" }),
      record({ categoryName: "Studieveiledning" }),
      record({ categoryName: "Karriere" }),
      record({ categoryName: null }),
    ];

    assert.deepEqual(categoryOptions(bookings), [
      "Karriere",
      "Studieveiledning",
    ]);
  });

  it("has a Norwegian label for every status", () => {
    assert.equal(bookingStatusLabel("booked"), "Booket");
    assert.equal(bookingStatusLabel("cancelledByStudent"), "Avbestilt av elev");
    assert.equal(
      bookingStatusLabel("cancelledByAdvisor"),
      "Avbestilt av rådgiver",
    );
    assert.equal(bookingStatusLabel("completed"), "Gjennomført");
    assert.equal(bookingStatusLabel("noShow"), "Ikke møtt");
  });
});
