import { connection } from "next/server";
import { z } from "zod";
import {
  BOOKING_DURATIONS,
  BOOKING_HORIZON_DAYS,
  DEFAULT_BOOKING_DURATION,
  addDays,
} from "@/lib/availability";
import { getAdvisorAvailability } from "@/lib/availabilityService";
import { toOsloDateString } from "@/lib/time";

const headers = { "Cache-Control": "no-store" };
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const querySchema = z.object({
  advisorId: z.coerce
    .number({ error: "Rådgiver mangler eller er ugyldig." })
    .int()
    .positive(),
  categoryId: z.coerce
    .number({ error: "Kategori mangler eller er ugyldig." })
    .int()
    .positive(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  duration: z.coerce
    .number()
    .int()
    .refine((value) => (BOOKING_DURATIONS as readonly number[]).includes(value), {
      error: "Varigheten må være 15, 30 eller 45 minutter.",
    })
    .optional(),
});

/** Maximum number of days returned in one availability request. */
const MAX_RANGE_DAYS = BOOKING_HORIZON_DAYS + 1;

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    advisorId: url.searchParams.get("advisorId") ?? undefined,
    categoryId: url.searchParams.get("categoryId") ?? undefined,
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    duration: url.searchParams.get("duration") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json(
      {
        error: "invalidQuery",
        issues: parsed.error.issues.map((issue) => issue.path.join(".")),
      },
      { status: 400, headers },
    );
  }

  const now = new Date();
  const today = toOsloDateString(now);
  const from = parsed.data.from ?? today;
  const latest = addDays(today, BOOKING_HORIZON_DAYS);
  const to = parsed.data.to ?? latest;

  if (to < from) {
    return Response.json(
      { error: "invalidDateRange" },
      { status: 400, headers },
    );
  }

  if (to > addDays(from, MAX_RANGE_DAYS - 1)) {
    return Response.json(
      { error: "dateRangeTooLong" },
      { status: 400, headers },
    );
  }

  const durationMinutes = parsed.data.duration ?? DEFAULT_BOOKING_DURATION;
  const days = await getAdvisorAvailability({
    advisorId: parsed.data.advisorId,
    categoryId: parsed.data.categoryId,
    from,
    to,
    durationMinutes,
    now,
  });

  return Response.json(
    {
      advisorId: parsed.data.advisorId,
      categoryId: parsed.data.categoryId,
      from,
      to,
      durationMinutes,
      days,
    },
    { headers },
  );
}
