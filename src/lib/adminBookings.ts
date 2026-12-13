import {
  bookingStatusLabel,
  filterAdvisorBookings,
  sortAdvisorBookings,
  type AdvisorBookingRecord,
  type BookingPeriod,
  type BookingSortKey,
  type SortDirection,
} from "@/lib/advisorBookings";
import type { BookingStatus } from "@/db/schema";

/**
 * Pure helpers for the admin booking list. Search, filters and sorting run in
 * client state, so nothing here touches the URL or the database.
 */

export type AdminBookingRecord = AdvisorBookingRecord & {
  advisorId: number;
  advisorName: string;
};

export type AdminBookingQueryState = {
  query: string;
  advisor: string;
  category: string;
  status: BookingStatus | "all";
  period: BookingPeriod;
  sortKey: BookingSortKey;
  direction: SortDirection;
};

export const DEFAULT_ADMIN_BOOKING_QUERY: AdminBookingQueryState = {
  query: "",
  advisor: "all",
  category: "all",
  status: "all",
  period: "all",
  sortKey: "startAt",
  direction: "descending",
};

/** The advisor filter runs on top of the shared booking filters. */
export function filterAdminBookings(
  bookings: ReadonlyArray<AdminBookingRecord>,
  state: Pick<
    AdminBookingQueryState,
    "query" | "advisor" | "category" | "status" | "period"
  >,
  now: Date,
): AdminBookingRecord[] {
  const filtered = filterAdvisorBookings(bookings, state, now);

  if (state.advisor === "all") {
    return filtered;
  }

  return filtered.filter((booking) => String(booking.advisorId) === state.advisor);
}

export function sortAdminBookings(
  bookings: ReadonlyArray<AdminBookingRecord>,
  sortKey: BookingSortKey,
  direction: SortDirection,
): AdminBookingRecord[] {
  return sortAdvisorBookings(bookings, sortKey, direction);
}

export function adminAdvisorOptions(
  bookings: ReadonlyArray<AdminBookingRecord>,
): Array<{ id: string; name: string }> {
  const byId = new Map<string, string>();

  for (const booking of bookings) {
    byId.set(String(booking.advisorId), booking.advisorName);
  }

  return [...byId.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "nb-NO"));
}

/** An active future booking must be cancelled before it can be deleted. */
export function canDeleteAdminBooking(
  booking: Pick<AdminBookingRecord, "status" | "endAt">,
  now: Date,
): boolean {
  return (
    booking.status !== "booked" ||
    new Date(booking.endAt).getTime() <= now.getTime()
  );
}

export function canMarkAdminStatus(
  booking: Pick<AdminBookingRecord, "status" | "startAt">,
  now: Date,
): boolean {
  return (
    booking.status === "booked" &&
    new Date(booking.startAt).getTime() <= now.getTime()
  );
}

export function canCancelAdminBooking(
  booking: Pick<AdminBookingRecord, "status">,
): boolean {
  return booking.status === "booked";
}

/** Quotes one CSV field and escapes embedded quotes. */
function csvField(value: string): string {
  const escaped = value.replaceAll('"', '""');

  return /[";\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
}

/**
 * CSV with a semicolon separator, which Norwegian Excel expects. The rows
 * contain personal data (name, email, reason), so the UI warns before export.
 */
export function adminBookingsToCsv(
  bookings: ReadonlyArray<AdminBookingRecord>,
): string {
  const header = [
    "Tid",
    "Rådgiver",
    "Kategori",
    "Navn",
    "E-post",
    "Sted",
    "Status",
    "Grunn",
  ];

  const lines = bookings.map((booking) =>
    [
      new Date(booking.startAt).toLocaleString("nb-NO", {
        timeZone: "Europe/Oslo",
      }),
      booking.advisorName,
      booking.categoryName ?? "",
      booking.studentName,
      booking.studentEmail,
      booking.locationName,
      bookingStatusLabel(booking.status),
      booking.reason ?? "",
    ]
      .map((field) => csvField(String(field)))
      .join(";"),
  );

  return [header.join(";"), ...lines].join("\r\n");
}
