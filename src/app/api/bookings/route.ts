import { connection } from "next/server";
import { bookingRequestSchema } from "@/lib/bookingValidation";
import {
  BookingError,
  BookingTokenError,
  SlotTakenError,
  createBooking,
} from "@/lib/bookingService";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  await connection();

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "invalidJson" },
      { status: 400, headers },
    );
  }

  const parsed = bookingRequestSchema.safeParse(body);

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

  if (Number.isNaN(new Date(parsed.data.startAt).getTime())) {
    return Response.json(
      { error: "invalidStartAt" },
      { status: 400, headers },
    );
  }

  try {
    const result = await createBooking({
      advisorId: parsed.data.advisorId,
      categoryId: parsed.data.categoryId,
      startAt: parsed.data.startAt,
      durationMinutes: parsed.data.durationMinutes,
      studentName: parsed.data.studentName,
      studentEmail: parsed.data.studentEmail,
      reason: parsed.data.reason || null,
      replacesToken: parsed.data.replaces ?? null,
    });

    const origin = new URL(request.url).origin;

    return Response.json(
      {
        ...result,
        manageUrl: `${origin}/time/${result.manageToken}?ny=1`,
      },
      { status: 201, headers },
    );
  } catch (error) {
    if (error instanceof SlotTakenError) {
      return Response.json(
        { error: "slotTaken" },
        { status: 409, headers },
      );
    }

    if (error instanceof BookingTokenError) {
      return Response.json(
        { error: "replacesInvalid" },
        { status: 409, headers },
      );
    }

    if (error instanceof BookingError) {
      const status = error.code === "advisorUnavailable" ? 404 : 400;

      return Response.json(
        { error: error.code },
        { status, headers },
      );
    }

    console.error("Booking failed", error);

    return Response.json(
      { error: "internalError" },
      { status: 500, headers },
    );
  }
}
