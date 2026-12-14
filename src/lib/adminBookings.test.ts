import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_ADMIN_BOOKING_QUERY,
  adminAdvisorOptions,
  adminBookingsToCsv,
  canDeleteAdminBooking,
  filterAdminBookings,
  sortAdminBookings,
  type AdminBookingRecord,
} from "./adminBookings";

const now = new Date("2026-12-13T10:00:00.000Z");

function booking(
  overrides: Partial<AdminBookingRecord> = {},
): AdminBookingRecord {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    advisorId: 1,
    advisorName: "Kari Nordmann",
    studentName: "Ola Elev",
    studentEmail: "ola@example.no",
    startAt: "2026-12-14T09:00:00.000Z",
    endAt: "2026-12-14T09:30:00.000Z",
    durationMinutes: 30,
    categoryName: "Studier",
    locationName: "Kontoret",
    locationAddress: "Testveien 1",
    status: "booked",
    reason: "Vil bytte linje",
    createdAt: "2026-12-10T08:00:00.000Z",
    sequence: 0,
    ...overrides,
  };
}

describe("filterAdminBookings", () => {
  it("matches name, email and reason", () => {
    const list = [
      booking(),
      booking({
        id: "b",
        studentName: "Kari Elev",
        studentEmail: "kari@example.no",
        reason: "Spørsmål om søknad",
      }),
    ];

    for (const query of ["ola", "OLA@EXAMPLE", "bytte linje"]) {
      const result = filterAdminBookings(
        list,
        { ...DEFAULT_ADMIN_BOOKING_QUERY, query },
        now,
      );

      assert.equal(result.length, 1);
      assert.equal(result[0].studentEmail, "ola@example.no");
    }
  });

  it("filters by advisor, category, status and period", () => {
    const list = [
      booking(),
      booking({
        id: "b",
        advisorId: 2,
        advisorName: "Per Hansen",
        categoryName: "Karriere",
        status: "completed",
        startAt: "2026-12-01T09:00:00.000Z",
        endAt: "2026-12-01T09:30:00.000Z",
      }),
    ];

    assert.equal(
      filterAdminBookings(list, { ...DEFAULT_ADMIN_BOOKING_QUERY, advisor: "2" }, now)
        .length,
      1,
    );
    assert.equal(
      filterAdminBookings(list, { ...DEFAULT_ADMIN_BOOKING_QUERY, category: "Studier" }, now)
        .length,
      1,
    );
    assert.equal(
      filterAdminBookings(list, { ...DEFAULT_ADMIN_BOOKING_QUERY, status: "completed" }, now)
        .length,
      1,
    );
    assert.equal(
      filterAdminBookings(list, { ...DEFAULT_ADMIN_BOOKING_QUERY, period: "upcoming" }, now)
        .length,
      1,
    );
    assert.equal(
      filterAdminBookings(list, { ...DEFAULT_ADMIN_BOOKING_QUERY, period: "previous" }, now)
        .length,
      1,
    );
  });

  it("keeps every booking in the default state", () => {
    assert.equal(
      filterAdminBookings([booking(), booking({ id: "b" })], DEFAULT_ADMIN_BOOKING_QUERY, now)
        .length,
      2,
    );
  });
});

describe("sortAdminBookings", () => {
  it("sorts by start time in both directions", () => {
    const list = [
      booking({ id: "late", startAt: "2026-12-20T09:00:00.000Z" }),
      booking({ id: "early", startAt: "2026-12-01T09:00:00.000Z" }),
    ];

    assert.equal(
      sortAdminBookings(list, "startAt", "ascending")[0].id,
      "early",
    );
    assert.equal(
      sortAdminBookings(list, "startAt", "descending")[0].id,
      "late",
    );
  });
});

describe("adminAdvisorOptions", () => {
  it("returns each advisor once, sorted by name", () => {
    const options = adminAdvisorOptions([
      booking({ advisorId: 2, advisorName: "Per Hansen" }),
      booking({ advisorId: 1, advisorName: "Kari Nordmann" }),
      booking({ id: "b", advisorId: 2, advisorName: "Per Hansen" }),
    ]);

    assert.deepEqual(options, [
      { id: "1", name: "Kari Nordmann" },
      { id: "2", name: "Per Hansen" },
    ]);
  });
});

describe("delete rules", () => {
  it("allows deleting a cancelled or finished booking", () => {
    assert.equal(
      canDeleteAdminBooking(
        booking({ status: "cancelledByAdvisor", endAt: "2027-01-01T00:00:00.000Z" }),
        now,
      ),
      true,
    );
    assert.equal(
      canDeleteAdminBooking(
        booking({ endAt: "2026-12-01T00:00:00.000Z" }),
        now,
      ),
      true,
    );
  });

  it("refuses an active future booking", () => {
    assert.equal(canDeleteAdminBooking(booking(), now), false);
  });
});

describe("adminBookingsToCsv", () => {
  it("writes a semicolon header and Norwegian status", () => {
    const csv = adminBookingsToCsv([booking()]);
    const [header, row] = csv.split("\r\n");

    assert.equal(
      header,
      "Tid;Rådgiver;Kategori;Navn;E-post;Sted;Status;Grunn",
    );
    assert.match(row, /Booket/);
    assert.match(row, /Ola Elev/);
  });

  it("quotes fields containing separators and quotes", () => {
    const csv = adminBookingsToCsv([
      booking({ studentName: 'Ola "O" Elev; Hamar', reason: "Linje 1\nLinje 2" }),
    ]);

    assert.match(csv, /"Ola ""O"" Elev; Hamar"/);
    assert.match(csv, /"Linje 1\nLinje 2"/);
  });
});
