import { connection } from "next/server";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import { advisorResponseHeaders, categoryErrorResponse } from "@/lib/advisorApiResponse";
import {
  createAdminCategory,
  listAdminCategories,
} from "@/lib/adminCategoryService";
import {
  adminCategorySchema,
} from "@/lib/advisorCategoryValidation";

const headers = advisorResponseHeaders;

export async function GET() {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const categories = await listAdminCategories();

  return Response.json({ categories }, { headers });
}

export async function POST(request: Request) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalidJson" }, { status: 400, headers });
  }

  const parsed = adminCategorySchema.safeParse(body);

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
    const category = await createAdminCategory({
      actorUserId: auth.session.user.id,
      input: {
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        sortOrder: parsed.data.sortOrder,
        active: parsed.data.active,
      },
    });

    return Response.json({ category }, { status: 201, headers });
  } catch (error) {
    return categoryErrorResponse(error);
  }
}
