import { connection } from "next/server";
import {
  cancelBookingSchema,
  manageTokenSchema,
} from "@/lib/bookingValidation";
import {
  BookingError,
  BookingTokenError,
  cancelBookingByToken,
} from "@/lib/bookingService";

const headers = { "Cache-Control": "no-store" };

type RouteContext = {
  params: Promise<{ token: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  await connection();

  const parsedToken = manageTokenSchema.safeParse((await context.params).token);

  if (!parsedToken.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  let body: unknown = {};

  try {
    const text = await request.text();
    body = text ? JSON.parse(text) : {};
  } catch {
    return Response.json({ error: "invalidJson" }, { status: 400, headers });
  }

  const parsedBody = cancelBookingSchema.safeParse(body);

  if (!parsedBody.success) {
    return Response.json(
      {
        error: "invalidRequest",
        issues: parsedBody.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400, headers },
    );
  }

  try {
    const result = await cancelBookingByToken(
      parsedToken.data,
      parsedBody.data.reason,
    );

    return Response.json(
      { status: "cancelled", bookingId: result.bookingId },
      { status: 200, headers },
    );
  } catch (error) {
    if (error instanceof BookingTokenError) {
      const status = error.code === "notFound" ? 404 : 409;

      return Response.json({ error: error.code }, { status, headers });
    }

    if (error instanceof BookingError) {
      return Response.json(
        { error: error.code },
        { status: 400, headers },
      );
    }

    console.error("Cancelling booking failed", error);

    return Response.json(
      { error: "internalError" },
      { status: 500, headers },
    );
  }
}
