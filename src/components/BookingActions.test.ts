import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BookingActions } from "./BookingActions";
import type { BookingLifecycleState } from "@/lib/bookingState";

function render(state: BookingLifecycleState, showNewConfirmation = false) {
  return renderToStaticMarkup(
    createElement(BookingActions, {
      token: "personlig-token",
      initialState: state,
      cancelDeadlineHours: 2,
      showNewConfirmation,
    }),
  );
}

describe("BookingActions", () => {
  it("announces a new booking with the confirmation banner", () => {
    const html = render("upcoming", true);

    assert.match(html, /Timen din er booket/);
    assert.match(html, /Legg til i kalender/);
    assert.match(html, /Endre time/);
    assert.match(html, /Avbestill time/);
    assert.match(html, /2 timer før/);
    assert.match(html, /role="status"/);
  });

  it("hides the confirmation banner without ?ny=1", () => {
    const html = render("upcoming", false);

    assert.doesNotMatch(html, /Timen din er booket/);
  });

  it("only offers the calendar after the deadline", () => {
    const html = render("locked");

    assert.match(html, /Det er for sent å endre eller avbestille her/);
    assert.match(html, /62 54 42 00/);
    assert.match(html, /Legg til i kalender/);
    assert.doesNotMatch(html, /Endre time/);
    assert.doesNotMatch(html, /Avbestill time/);
  });

  it("offers a new booking after cancellation", () => {
    const html = render("cancelled");

    assert.match(html, /Timen er avbestilt/);
    assert.match(html, /Bestill ny time/);
    assert.match(html, /role="status"/);
    assert.doesNotMatch(html, /Legg til i kalender/);
  });

  it("points to the new link when the booking was replaced", () => {
    const html = render("replaced");

    assert.match(html, /Denne timen er endret til en ny tid/);
    assert.match(html, /Sjekk e-posten din/);
    assert.doesNotMatch(html, /Avbestill time/);
  });

  it("shows a completed booking without actions", () => {
    const html = render("completed");

    assert.match(html, /Denne timen er gjennomført/);
    assert.doesNotMatch(html, /Legg til i kalender/);
    assert.doesNotMatch(html, /Endre time/);
  });

  it("uses a native modal dialog that closes with Escape or the close button", () => {
    const html = render("upcoming", true);

    // The Designsystemet Dialog renders <dialog> and opens it with showModal,
    // which gives the browser's focus trap, Escape handling and focus return.
    assert.match(html, /<dialog[^>]*id="cancel-booking-dialog"/);
    assert.match(html, /command="show-modal"/);
    assert.match(html, /commandfor="cancel-booking-dialog"/);
    assert.match(html, /Avbestill time\?/);
    assert.match(html, /Årsak \(valgfritt\)/);
    assert.match(html, /command="close"/);
  });
});
