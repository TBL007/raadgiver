import { connection } from "next/server";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import { adminResponseHeaders } from "@/lib/adminApiResponse";
import { listAdminBookings, toAdminBookingRecord } from "@/lib/adminBookingService";
import { defaultAdvisorBookingRange } from "@/lib/advisorBookingService";
import { advisorBookingsQuerySchema } from "@/lib/advisorValidation";

const headers = adminResponseHeaders;

export async function GET(request: Request) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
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
        error: "invalidRequest",
        issues: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400, headers },
    );
  }

  const fallback = defaultAdvisorBookingRange();
  const from = parsed.data.from ? new Date(parsed.data.from) : fallback.from;
  const to = parsed.data.to ? new Date(parsed.data.to) : fallback.to;

  if (from.getTime() > to.getTime()) {
    return Response.json({ error: "invalidRange" }, { status: 400, headers });
  }

  const list = await listAdminBookings({
    from,
    to,
    offset: parsed.data.offset,
  });

  return Response.json(
    {
      bookings: list.bookings.map(toAdminBookingRecord),
      hasMore: list.hasMore,
    },
    { headers },
  );
}
