import { connection } from "next/server";
import { getAdvisorFeedByToken } from "@/lib/advisorBookingService";
import { feedTokenSchema } from "@/lib/advisorValidation";
import { buildBookingsIcs } from "@/lib/ics";

const noStoreHeaders = { "Cache-Control": "no-store" };

type RouteContext = {
  params: Promise<{ token: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  await connection();

  const parsed = feedTokenSchema.safeParse((await context.params).token);

  if (!parsed.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers: noStoreHeaders });
  }

  const feed = await getAdvisorFeedByToken(parsed.data);

  if (!feed) {
    return Response.json({ error: "notFound" }, { status: 404, headers: noStoreHeaders });
  }

  const ics = buildBookingsIcs(
    feed.bookings.map((item) => ({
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

  return new Response(ics, {
    headers: {
      // A calendar client may cache the feed briefly. The URL itself is the
      // secret, so it must never be stored by shared proxies.
      "Cache-Control": "private, max-age=300",
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="radgivertimer.ics"',
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
}
