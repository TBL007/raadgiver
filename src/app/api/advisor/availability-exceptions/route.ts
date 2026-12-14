import { connection } from "next/server";
import {
  advisorResponseHeaders,
  availabilityErrorResponse,
  validationResponse,
} from "@/lib/advisorApiResponse";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import {
  createAvailabilityException,
  listAvailabilityExceptions,
} from "@/lib/advisorAvailabilityService";
import { exceptionRequestSchema } from "@/lib/advisorAvailabilityValidation";

const headers = advisorResponseHeaders;

export async function GET() {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const exceptions = await listAvailabilityExceptions(auth.advisor.id);

  return Response.json({ exceptions }, { headers });
}

export async function POST(request: Request) {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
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
    const exception = await createAvailabilityException({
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

    return Response.json({ exception }, { status: 201, headers });
  } catch (error) {
    return availabilityErrorResponse(error);
  }
}
