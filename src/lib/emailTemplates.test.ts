import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { EmailType } from "@/db/schema";
import {
  renderEmail,
  type EmailRenderContext,
} from "./emailTemplates";

const types: EmailType[] = [
  "confirmation",
  "changed",
  "cancelled",
  "reminder",
  "locationChanged",
];

const context: EmailRenderContext = {
  bookingId: "0b7c2d6e-6f4c-4c1e-9d0f-8c5f5a1f2b3c",
  sequence: 0,
  recipientRole: "student",
  studentName: "Kari Elev",
  advisorName: "Ola Nordmann",
  categoryName: "Studieveiledning",
  startAt: new Date("2026-12-07T08:30:00.000Z"),
  endAt: new Date("2026-12-07T09:00:00.000Z"),
  durationMinutes: 30,
  locationName: "Hamar – Storgata 10",
  locationAddress: "Storgata 10, 2317 Hamar",
  reason: "Jeg vil vite mer om studier i utlandet.",
  manageUrl: "https://raadgiver.example.test/time/personlig-token",
};

function render(type: EmailType, overrides: Partial<EmailRenderContext> = {}) {
  return renderEmail(type, { ...context, ...overrides });
}

function unfold(value: string): string {
  return value.replaceAll(/\r\n[ \t]/g, "");
}

describe("renderEmail", () => {
  for (const type of types) {
    it(`renders subject, html and text for ${type}`, () => {
      const mail = render(type);

      assert.ok(mail.subject.length > 0);
      assert.match(mail.html, /<!doctype html>/);
      assert.match(mail.html, /lang="nb"/);
      assert.match(mail.html, /Kari Elev/);
      assert.match(mail.html, /Ola Nordmann/);
      assert.match(mail.html, /Studieveiledning/);
      assert.match(mail.text, /Tid:/);
      assert.match(mail.text, /Rådgiver: Ola Nordmann/);
      assert.match(mail.text, /Dette er en prototype laget som skoleoppgave\./);
    });
  }

  it("links to the personal page when a link is available", () => {
    const mail = render("confirmation");

    assert.match(mail.text, /https:\/\/raadgiver\.example\.test\/time\/personlig-token/);
    assert.match(mail.html, /href="https:\/\/raadgiver\.example\.test\/time\/personlig-token"/);
    assert.doesNotMatch(mail.text, /Bruk lenken i bekreftelsen din\./);
  });

  it("falls back to the confirmation when there is no link", () => {
    const mail = render("reminder", { manageUrl: null });

    assert.match(mail.text, /Bruk lenken i bekreftelsen din\./);
    assert.match(mail.html, /Bruk lenken i bekreftelsen din\./);
    assert.doesNotMatch(mail.html, /href="https:\/\/raadgiver\.example\.test/);
  });

  it("greets the advisor without exposing the student name as a greeting", () => {
    const mail = render("cancelled", { recipientRole: "advisor" });

    assert.match(mail.text, /^Hei!/);
    assert.match(mail.text, /Timen med Kari Elev er avbestilt\./);
  });

  it("includes the cancellation reason only when one was given", () => {
    const withReason = render("cancelled", {
      cancellationReason: "Jeg ble syk.",
    });
    const withoutReason = render("cancelled", { cancellationReason: null });

    assert.match(withReason.text, /Årsak til avbestilling: Jeg ble syk\./);
    assert.doesNotMatch(withoutReason.text, /Årsak til avbestilling/);
  });

  it("escapes user text in the html body", () => {
    const mail = render("confirmation", {
      reason: "<script>alert('hei')</script>",
    });

    assert.doesNotMatch(mail.html, /<script>/);
    assert.match(mail.html, /&lt;script&gt;/);
  });

  it("attaches a confirmed calendar event to a confirmation", () => {
    const mail = render("confirmation");
    const ics = unfold(mail.attachments[0]?.content ?? "");

    assert.equal(mail.attachments.length, 1);
    assert.equal(mail.attachments[0].filename, "veiledning.ics");
    assert.match(ics, /STATUS:CONFIRMED/);
    assert.match(ics, /SUMMARY:Veiledning hos Ola Nordmann/);
  });

  it("attaches the new event to a change", () => {
    const mail = render("changed", { sequence: 1 });
    const ics = unfold(mail.attachments[0]?.content ?? "");

    assert.match(ics, /SEQUENCE:1/);
    assert.match(ics, /STATUS:CONFIRMED/);
  });

  it("cancels the calendar event when the booking is cancelled", () => {
    const mail = render("cancelled", { sequence: 1 });
    const ics = unfold(mail.attachments[0]?.content ?? "");

    assert.match(ics, /METHOD:CANCEL/);
    assert.match(ics, /STATUS:CANCELLED/);
    assert.match(ics, /UID:booking-0b7c2d6e-6f4c-4c1e-9d0f-8c5f5a1f2b3c@/);
  });

  it("attaches the updated event to a location change", () => {
    const mail = render("locationChanged", { sequence: 2 });
    const ics = unfold(mail.attachments[0]?.content ?? "");

    assert.equal(mail.attachments.length, 1);
    assert.match(ics, /SEQUENCE:2/);
    assert.match(ics, /LOCATION:Hamar – Storgata 10/);
  });

  it("does not attach a calendar file to reminders", () => {
    assert.deepEqual(render("reminder").attachments, []);
  });
});
