import { connection } from "next/server";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import {
  defaultAdvisorBookingRange,
  listAdvisorBookings,
  toAdvisorBookingRecord,
} from "@/lib/advisorBookingService";
import { advisorBookingsQuerySchema } from "@/lib/advisorValidation";

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

export async function GET(request: Request) {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const url = new URL(request.url);
  const parsed = advisorBookingsQuerySchema.safeParse({
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    offset: url.searchParams.get("offset") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json(
      {
        error: "invalidQuery",
        issues: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400, headers },
    );
  }

  const fallback = defaultAdvisorBookingRange();
  const result = await listAdvisorBookings({
    advisorId: auth.advisor.id,
    from: parsed.data.from ? new Date(parsed.data.from) : fallback.from,
    to: parsed.data.to ? new Date(parsed.data.to) : fallback.to,
    offset: parsed.data.offset,
  });

  return Response.json(
    {
      bookings: result.bookings.map(toAdvisorBookingRecord),
      hasMore: result.hasMore,
      advisorName: result.advisorName,
    },
    { headers },
  );
}
