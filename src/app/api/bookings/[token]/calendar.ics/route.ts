import { connection } from "next/server";
import { buildManageUrl } from "@/lib/appUrl";
import { getBookingByToken } from "@/lib/bookingService";
import { manageTokenSchema } from "@/lib/bookingValidation";
import { buildBookingIcs } from "@/lib/ics";

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

type RouteContext = {
  params: Promise<{ token: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  await connection();

  const parsedToken = manageTokenSchema.safeParse((await context.params).token);

  if (!parsedToken.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  const booking = await getBookingByToken(parsedToken.data);

  if (!booking) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  const ics = buildBookingIcs({
    bookingId: booking.id,
    sequence: booking.sequence,
    startAt: booking.startAt,
    endAt: booking.endAt,
    advisorName: booking.advisorName,
    categoryName: booking.categoryName,
    locationName: booking.locationName,
    locationAddress: booking.locationAddress,
    reason: booking.reason,
    manageUrl: buildManageUrl(parsedToken.data),
    cancelled: booking.state === "cancelled" || booking.state === "replaced",
  });

  return new Response(ics, {
    status: 200,
    headers: {
      ...headers,
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="veiledning.ics"',
    },
  });
}
