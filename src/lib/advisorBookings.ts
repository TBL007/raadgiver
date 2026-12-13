import type { BookingStatus } from "@/db/schema";

/**
 * Pure list helpers for the advisor's booking table. Search, filters and sort
 * run in client state, so none of this touches the URL or the database.
 */

export type AdvisorBookingRecord = {
  id: string;
  studentName: string;
  studentEmail: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  categoryName: string | null;
  locationName: string;
  locationAddress: string;
  status: BookingStatus;
  reason: string | null;
  createdAt: string;
  sequence: number;
};

export type BookingPeriod = "upcoming" | "previous" | "all";
export type BookingSortKey = "startAt" | "studentName" | "categoryName";
export type SortDirection = "ascending" | "descending";

export type BookingQueryState = {
  query: string;
  category: string;
  status: BookingStatus | "all";
  period: BookingPeriod;
  sortKey: BookingSortKey;
  direction: SortDirection;
};

export const DEFAULT_BOOKING_QUERY: BookingQueryState = {
  query: "",
  category: "all",
  status: "all",
  period: "upcoming",
  sortKey: "startAt",
  direction: "ascending",
};

const STATUS_LABELS: Record<BookingStatus, string> = {
  booked: "Booket",
  cancelledByStudent: "Avbestilt av elev",
  cancelledByAdvisor: "Avbestilt av rådgiver",
  completed: "Gjennomført",
  noShow: "Ikke møtt",
};

export function bookingStatusLabel(status: BookingStatus): string {
  return STATUS_LABELS[status];
}

/** Normalizes Norwegian letters so "oe" and "ø" can match the same text. */
function normalize(value: string): string {
  return value
    .toLocaleLowerCase("nb-NO")
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .replaceAll("æ", "ae")
    .replaceAll("ø", "o")
    .replaceAll("å", "a");
}

export function isBookingUpcoming(
  booking: Pick<AdvisorBookingRecord, "startAt">,
  now: Date,
): boolean {
  return new Date(booking.startAt).getTime() >= now.getTime();
}

export function filterAdvisorBookings(
  bookings: ReadonlyArray<AdvisorBookingRecord>,
  state: Pick<
    BookingQueryState,
    "query" | "category" | "status" | "period"
  >,
  now: Date,
): AdvisorBookingRecord[] {
  const needle = normalize(state.query.trim());

  return bookings.filter((booking) => {
    if (state.status !== "all" && booking.status !== state.status) {
      return false;
    }

    if (state.category !== "all" && booking.categoryName !== state.category) {
      return false;
    }

    if (state.period === "upcoming" && !isBookingUpcoming(booking, now)) {
      return false;
    }

    if (state.period === "previous" && isBookingUpcoming(booking, now)) {
      return false;
    }

    if (!needle) {
      return true;
    }

    const haystack = normalize(
      [booking.studentName, booking.studentEmail, booking.reason ?? ""].join(
        " ",
      ),
    );

    return haystack.includes(needle);
  });
}

export function sortAdvisorBookings(
  bookings: ReadonlyArray<AdvisorBookingRecord>,
  sortKey: BookingSortKey,
  direction: SortDirection,
): AdvisorBookingRecord[] {
  const factor = direction === "ascending" ? 1 : -1;

  return [...bookings].sort((a, b) => {
    if (sortKey === "startAt") {
      return (
        (new Date(a.startAt).getTime() - new Date(b.startAt).getTime()) *
        factor
      );
    }

    if (sortKey === "studentName") {
      return a.studentName.localeCompare(b.studentName, "nb-NO") * factor;
    }

    return (
      (a.categoryName ?? "").localeCompare(b.categoryName ?? "", "nb-NO") *
      factor
    );
  });
}

export function countByStatus(
  bookings: ReadonlyArray<AdvisorBookingRecord>,
): Record<BookingStatus, number> {
  const counts: Record<BookingStatus, number> = {
    booked: 0,
    cancelledByStudent: 0,
    cancelledByAdvisor: 0,
    completed: 0,
    noShow: 0,
  };

  for (const booking of bookings) {
    counts[booking.status] += 1;
  }

  return counts;
}

export function canCancelBooking(
  booking: Pick<AdvisorBookingRecord, "status">,
): boolean {
  return booking.status === "booked";
}

export function canSendReminder(
  booking: Pick<AdvisorBookingRecord, "status" | "startAt">,
  now: Date,
): boolean {
  return booking.status === "booked" && isBookingUpcoming(booking, now);
}

export function canMarkStatus(
  booking: Pick<AdvisorBookingRecord, "status" | "startAt">,
  now: Date,
): boolean {
  return (
    booking.status === "booked" &&
    new Date(booking.startAt).getTime() <= now.getTime()
  );
}

export function categoryOptions(
  bookings: ReadonlyArray<AdvisorBookingRecord>,
): string[] {
  return [
    ...new Set(
      bookings
        .map((booking) => booking.categoryName)
        .filter((name): name is string => Boolean(name)),
    ),
  ].sort((a, b) => a.localeCompare(b, "nb-NO"));
}

/** Calendar period shown in the list header, in Norwegian. */
export function periodLabel(period: BookingPeriod): string {
  switch (period) {
    case "upcoming":
      return "Kommende";
    case "previous":
      return "Tidligere";
    default:
      return "Alle";
  }
}
