import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBookingIcs, type BookingIcsInput } from "./ics";

const baseInput: BookingIcsInput = {
  bookingId: "0b7c2d6e-6f4c-4c1e-9d0f-8c5f5a1f2b3c",
  sequence: 0,
  startAt: new Date("2026-12-07T08:30:00.000Z"),
  endAt: new Date("2026-12-07T09:00:00.000Z"),
  advisorName: "Ola Nordmann",
  categoryName: "Studieveiledning",
  locationName: "Hamar – Storgata 10",
  locationAddress: "Storgata 10, 2317 Hamar",
  reason: "Jeg vil vite mer om studier i utlandet.",
  manageUrl: "https://raadgiver.example.test/time/personlig-token",
  baseUrl: "https://raadgiver.example.test",
};

/** Unfolds the CRLF + whitespace line folding the ics library applies. */
function unfold(value: string): string {
  return value.replaceAll(/\r\n[ \t]/g, "");
}

function line(ics: string, name: string): string | undefined {
  return unfold(ics)
    .split("\r\n")
    .find((entry) => entry.startsWith(`${name}:`) || entry.startsWith(`${name};`));
}

describe("buildBookingIcs", () => {
  it("writes the identity, time and sequence for a booking", () => {
    const ics = buildBookingIcs(baseInput);

    assert.equal(
      line(ics, "UID"),
      "UID:booking-0b7c2d6e-6f4c-4c1e-9d0f-8c5f5a1f2b3c@raadgiver.example.test",
    );
    assert.equal(line(ics, "SEQUENCE"), "SEQUENCE:0");
    assert.equal(line(ics, "DTSTART"), "DTSTART:20261207T083000Z");
    assert.equal(line(ics, "DTEND"), "DTEND:20261207T090000Z");
    assert.match(ics, /^BEGIN:VCALENDAR/);
    assert.match(ics, /END:VCALENDAR\r\n$/);
  });

  it("writes the human-readable event details", () => {
    const unfolded = unfold(buildBookingIcs(baseInput));

    assert.match(unfolded, /SUMMARY:Veiledning hos Ola Nordmann/);
    assert.match(
      unfolded,
      /LOCATION:Hamar – Storgata 10\\, Storgata 10\\, 2317 Hamar/,
    );
    assert.match(unfolded, /Kategori: Studieveiledning/);
    assert.match(unfolded, /Grunn: Jeg vil vite mer om studier i utlandet\./);
    assert.match(
      unfolded,
      /Se\\, endre eller avbestill: https:\/\/raadgiver\.example\.test\/time\/personlig-token/,
    );
  });

  it("adds a one-hour display reminder", () => {
    const unfolded = unfold(buildBookingIcs(baseInput));

    assert.match(unfolded, /BEGIN:VALARM/);
    assert.match(unfolded, /TRIGGER:-PT1H/);
    assert.match(unfolded, /ACTION:DISPLAY/);
  });

  it("raises the sequence when the booking changes", () => {
    const ics = buildBookingIcs({ ...baseInput, sequence: 3 });

    assert.equal(line(ics, "SEQUENCE"), "SEQUENCE:3");
  });

  it("cancels the existing event instead of creating a new one", () => {
    const ics = buildBookingIcs({
      ...baseInput,
      sequence: 2,
      cancelled: true,
    });

    assert.equal(line(ics, "METHOD"), "METHOD:CANCEL");
    assert.equal(line(ics, "STATUS"), "STATUS:CANCELLED");
    assert.equal(
      line(ics, "UID"),
      "UID:booking-0b7c2d6e-6f4c-4c1e-9d0f-8c5f5a1f2b3c@raadgiver.example.test",
    );
    assert.equal(line(ics, "SEQUENCE"), "SEQUENCE:2");
  });

  it("keeps the status confirmed for an active booking", () => {
    const ics = buildBookingIcs(baseInput);

    assert.equal(line(ics, "STATUS"), "STATUS:CONFIRMED");
  });
});
