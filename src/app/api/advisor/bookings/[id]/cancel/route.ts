import { connection } from "next/server";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import {
  AdvisorBookingError,
  cancelAdvisorBooking,
} from "@/lib/advisorBookingService";
import {
  advisorBookingIdSchema,
  advisorCancelSchema,
} from "@/lib/advisorValidation";

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const parsedId = advisorBookingIdSchema.safeParse((await context.params).id);

  if (!parsedId.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  let body: unknown = {};

  try {
    const text = await request.text();
    body = text ? JSON.parse(text) : {};
  } catch {
    return Response.json({ error: "invalidJson" }, { status: 400, headers });
  }

  const parsedBody = advisorCancelSchema.safeParse(body);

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
    const result = await cancelAdvisorBooking({
      advisorId: auth.advisor.id,
      bookingId: parsedId.data,
      actorUserId: auth.session.user.id,
      reason: parsedBody.data.reason,
    });

    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof AdvisorBookingError) {
      return Response.json(
        { error: error.code },
        { status: error.code === "notFound" ? 404 : 409, headers },
      );
    }

    console.error("Advisor cancellation failed", error);

    return Response.json({ error: "internalError" }, { status: 500, headers });
  }
}
