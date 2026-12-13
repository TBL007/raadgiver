import { connection } from "next/server";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import {
  adminAdvisorErrorResponse,
  adminResponseHeaders,
} from "@/lib/adminApiResponse";
import { setAdminAdvisorActive } from "@/lib/adminAdvisorService";
import { advisorDisableSchema, advisorIdSchema } from "@/lib/adminAdvisorValidation";

const headers = adminResponseHeaders;

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * Disables an advisor. When future bookings exist the first call answers 409
 * with their count, and the same endpoint is called again with
 * `{ "affectedAction": "keep" | "cancel" }`.
 */
export async function POST(request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const parsedId = advisorIdSchema.safeParse((await context.params).id);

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

  const parsed = advisorDisableSchema.safeParse(body);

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

  try {
    const result = await setAdminAdvisorActive({
      actorUserId: auth.session.user.id,
      id: parsedId.data,
      active: false,
      affectedAction: parsed.data.affectedAction,
    });

    if (!result.disabled) {
      return Response.json(
        { error: "affectedBookings", bookingCount: result.upcomingBookings },
        { status: 409, headers },
      );
    }

    return Response.json(result, { headers });
  } catch (error) {
    return adminAdvisorErrorResponse(error);
  }
}
