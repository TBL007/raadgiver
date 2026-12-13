import { connection } from "next/server";
import {
  advisorResponseHeaders,
  availabilityErrorResponse,
  validationResponse,
} from "@/lib/advisorApiResponse";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import {
  createAvailabilityRule,
  listAvailabilityRules,
} from "@/lib/advisorAvailabilityService";
import { ruleRequestSchema } from "@/lib/advisorAvailabilityValidation";

const headers = advisorResponseHeaders;

export async function GET() {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const rules = await listAvailabilityRules(auth.advisor.id);

  return Response.json({ rules }, { headers });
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

  const parsed = ruleRequestSchema.safeParse(body);

  if (!parsed.success) {
    return validationResponse(parsed.error.issues);
  }

  try {
    const { affectedAction, ...input } = parsed.data;
    const rule = await createAvailabilityRule({
      advisorId: auth.advisor.id,
      actorUserId: auth.session.user.id,
      affectedAction,
      input: {
        ...input,
        validFrom: input.validFrom ?? null,
        validTo: input.validTo ?? null,
      },
    });

    return Response.json({ rule }, { status: 201, headers });
  } catch (error) {
    return availabilityErrorResponse(error);
  }
}
