import { connection } from "next/server";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import { getAdvisorCalendarBookings } from "@/lib/advisorBookingService";
import { buildBookingsIcs } from "@/lib/ics";

const headers = {
  "Cache-Control": "no-store",
  "Content-Type": "text/calendar; charset=utf-8",
  "Content-Disposition": 'attachment; filename="radgivertimer.ics"',
  "Referrer-Policy": "no-referrer",
};

export async function GET() {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const bookings = await getAdvisorCalendarBookings(auth.advisor.id);

  const ics = buildBookingsIcs(
    bookings.map((item) => ({
      bookingId: item.bookingId,
      sequence: item.sequence,
      startAt: item.startAt,
      endAt: item.endAt,
      advisorName: item.advisorName,
      categoryName: item.categoryName,
      locationName: item.locationName,
      locationAddress: item.locationAddress,
      reason: item.reason,
      manageUrl: null,
    })),
  );

  return new Response(ics, { headers });
}
