import { connection } from "next/server";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import { adminBookingErrorResponse, adminResponseHeaders } from "@/lib/adminApiResponse";
import { deleteAdminBooking } from "@/lib/adminBookingService";
import { advisorBookingIdSchema } from "@/lib/advisorValidation";

const headers = adminResponseHeaders;

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * Permanently deletes a booking that is cancelled, completed, not attended or
 * already over. An active future booking returns 409 and must be cancelled
 * first, so a student never loses a time without an email.
 */
export async function DELETE(_request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const parsedId = advisorBookingIdSchema.safeParse((await context.params).id);

  if (!parsedId.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  try {
    await deleteAdminBooking({
      bookingId: parsedId.data,
      actorUserId: auth.session.user.id,
    });

    return Response.json({ status: "deleted" }, { headers });
  } catch (error) {
    return adminBookingErrorResponse(error);
  }
}
