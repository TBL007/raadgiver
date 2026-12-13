import { connection } from "next/server";
import {
  advisorResponseHeaders,
  availabilityErrorResponse,
  validationResponse,
} from "@/lib/advisorApiResponse";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import {
  deleteAvailabilityException,
  updateAvailabilityException,
} from "@/lib/advisorAvailabilityService";
import {
  affectedActionQuerySchema,
  availabilityIdSchema,
  exceptionRequestSchema,
} from "@/lib/advisorAvailabilityValidation";

const headers = advisorResponseHeaders;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const parsedId = availabilityIdSchema.safeParse((await context.params).id);

  if (!parsedId.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalidJson" }, { status: 400, headers });
  }

  const parsed = exceptionRequestSchema.safeParse(body);

  if (!parsed.success) {
    return validationResponse(parsed.error.issues);
  }

  try {
    const { affectedAction, ...input } = parsed.data;
    const exception = await updateAvailabilityException({
      id: parsedId.data,
      advisorId: auth.advisor.id,
      actorUserId: auth.session.user.id,
      affectedAction,
      input: {
        date: input.date,
        type: input.type,
        startMinute: input.startMinute ?? null,
        endMinute: input.endMinute ?? null,
        locationId: input.locationId ?? null,
        note: input.note ?? null,
      },
    });

    return Response.json({ exception }, { headers });
  } catch (error) {
    return availabilityErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const parsedId = availabilityIdSchema.safeParse((await context.params).id);

  if (!parsedId.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  const url = new URL(request.url);
  const parsedQuery = affectedActionQuerySchema.safeParse({
    affectedAction: url.searchParams.get("affectedAction") ?? undefined,
  });

  if (!parsedQuery.success) {
    return validationResponse(parsedQuery.error.issues);
  }

  try {
    await deleteAvailabilityException({
      id: parsedId.data,
      advisorId: auth.advisor.id,
      actorUserId: auth.session.user.id,
      affectedAction: parsedQuery.data.affectedAction,
    });

    return Response.json({ status: "deleted" }, { headers });
  } catch (error) {
    return availabilityErrorResponse(error);
  }
}
