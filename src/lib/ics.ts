import { createEvent, createEvents, type EventAttributes } from "ics";

export type BookingIcsInput = {
  bookingId: string;
  sequence: number;
  startAt: Date;
  endAt: Date;
  advisorName: string;
  categoryName: string | null;
  locationName: string;
  locationAddress: string;
  reason: string | null;
  manageUrl: string | null;
  cancelled?: boolean;
  /** Defaults to APP_BASE_URL. Only the host is used, in the UID. */
  baseUrl?: string;
};

function uidHost(baseUrl: string | undefined): string {
  const value =
    baseUrl ?? process.env.APP_BASE_URL ?? "http://localhost:3000";

  try {
    return new URL(value).host;
  } catch {
    return "localhost:3000";
  }
}

function descriptionFor(input: BookingIcsInput): string {
  const lines = [
    input.categoryName ? `Kategori: ${input.categoryName}` : null,
    input.reason ? `Grunn: ${input.reason}` : null,
    input.manageUrl
      ? `Se, endre eller avbestill: ${input.manageUrl}`
      : null,
  ];

  return lines.filter((line): line is string => Boolean(line)).join("\n");
}

/**
 * Builds one calendar event for a booking. The same UID is kept for the whole
 * lifecycle, and the sequence increases on cancel, change and location change
 * so calendars update the existing event instead of adding a new one.
 */
function toEventAttributes(input: BookingIcsInput): EventAttributes {
  return {
    start: input.startAt.getTime(),
    startInputType: "utc",
    startOutputType: "utc",
    end: input.endAt.getTime(),
    endInputType: "utc",
    endOutputType: "utc",
    title: `Veiledning hos ${input.advisorName}`,
    description: descriptionFor(input),
    location: `${input.locationName}, ${input.locationAddress}`,
    uid: `booking-${input.bookingId}@${uidHost(input.baseUrl)}`,
    sequence: input.sequence,
    status: input.cancelled ? "CANCELLED" : "CONFIRMED",
    method: input.cancelled ? "CANCEL" : "PUBLISH",
    calName: "Rådgivertime",
    alarms: [
      {
        action: "display",
        description: "Påminnelse om veiledning",
        trigger: { hours: 1, before: true },
      },
    ],
  };
}

/** Builds a single-event calendar, used by links and email attachments. */
export function buildBookingIcs(input: BookingIcsInput): string {
  const { error, value } = createEvent(toEventAttributes(input));

  if (error || !value) {
    throw error ?? new Error("Kunne ikke lage kalenderfil");
  }

  return value;
}

/**
 * Builds one calendar with several events, used by the advisor's download and
 * calendar subscription. An empty list still returns a valid calendar so the
 * subscription does not fail before the first booking.
 */
export function buildBookingsIcs(inputs: BookingIcsInput[]): string {
  if (inputs.length === 0) {
    return [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//raadgiver//Rådgivertime//NO",
      "CALSCALE:GREGORIAN",
      "END:VCALENDAR",
      "",
    ].join("\r\n");
  }

  const { error, value } = createEvents(inputs.map(toEventAttributes));

  if (error || !value) {
    throw error ?? new Error("Kunne ikke lage kalenderfil");
  }

  return value;
}
