import { connection } from "next/server";
import {
  advisorResponseHeaders,
  categoryErrorResponse,
  validationResponse,
} from "@/lib/advisorApiResponse";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import {
  listAdvisorCategoryOptions,
  setAdvisorCategories,
} from "@/lib/advisorCategoryService";
import { advisorCategorySelectionSchema } from "@/lib/advisorCategoryValidation";

const headers = advisorResponseHeaders;

export async function GET() {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const categories = await listAdvisorCategoryOptions(auth.advisor.id);

  return Response.json({ categories }, { headers });
}

export async function PUT(request: Request) {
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

  const parsed = advisorCategorySelectionSchema.safeParse(body);

  if (!parsed.success) {
    return validationResponse(parsed.error.issues);
  }

  try {
    const categories = await setAdvisorCategories({
      advisorId: auth.advisor.id,
      actorUserId: auth.session.user.id,
      categoryIds: parsed.data.categoryIds,
    });

    return Response.json({ categories }, { headers });
  } catch (error) {
    return categoryErrorResponse(error);
  }
}
