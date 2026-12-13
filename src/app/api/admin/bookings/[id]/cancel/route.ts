import { connection } from "next/server";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import { adminBookingErrorResponse, adminResponseHeaders } from "@/lib/adminApiResponse";
import { cancelAdminBooking } from "@/lib/adminBookingService";
import { advisorBookingIdSchema, advisorCancelSchema } from "@/lib/advisorValidation";

const headers = adminResponseHeaders;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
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
    const result = await cancelAdminBooking({
      bookingId: parsedId.data,
      actorUserId: auth.session.user.id,
      reason: parsedBody.data.reason || null,
    });

    return Response.json(result, { headers });
  } catch (error) {
    return adminBookingErrorResponse(error);
  }
}
