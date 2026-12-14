import { connection } from "next/server";
import {
  advisorResponseHeaders,
  categoryErrorResponse,
  validationResponse,
} from "@/lib/advisorApiResponse";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import { createCategory } from "@/lib/advisorCategoryService";
import { categoryRequestSchema } from "@/lib/advisorCategoryValidation";

const headers = advisorResponseHeaders;

/**
 * Creates a shared category. Any advisor may add a category so a missing topic
 * does not block their bookings. Editing and deactivating shared categories is
 * reserved for the admin area and belongs to a later phase.
 */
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

  const parsed = categoryRequestSchema.safeParse(body);

  if (!parsed.success) {
    return validationResponse(parsed.error.issues);
  }

  try {
    const category = await createCategory({
      advisorId: auth.advisor.id,
      actorUserId: auth.session.user.id,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
    });

    return Response.json({ category }, { status: 201, headers });
  } catch (error) {
    return categoryErrorResponse(error);
  }
}
