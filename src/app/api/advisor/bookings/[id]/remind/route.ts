import { connection } from "next/server";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import {
  AdvisorBookingError,
  sendAdvisorReminder,
} from "@/lib/advisorBookingService";
import { advisorBookingIdSchema } from "@/lib/advisorValidation";

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const parsedId = advisorBookingIdSchema.safeParse((await context.params).id);

  if (!parsedId.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  try {
    const result = await sendAdvisorReminder({
      advisorId: auth.advisor.id,
      bookingId: parsedId.data,
      actorUserId: auth.session.user.id,
    });

    return Response.json({ status: "queued", ...result }, { headers });
  } catch (error) {
    if (error instanceof AdvisorBookingError) {
      const status =
        error.code === "notFound"
          ? 404
          : error.code === "reminderTooSoon"
            ? 429
            : 409;

      return Response.json({ error: error.code }, { status, headers });
    }

    console.error("Advisor reminder failed", error);

    return Response.json({ error: "internalError" }, { status: 500, headers });
  }
}
