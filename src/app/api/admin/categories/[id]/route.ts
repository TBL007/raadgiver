import { connection } from "next/server";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import { advisorResponseHeaders, categoryErrorResponse } from "@/lib/advisorApiResponse";
import {
  deleteAdminCategory,
  updateAdminCategory,
} from "@/lib/adminCategoryService";
import {
  adminCategorySchema,
  categoryIdSchema,
} from "@/lib/advisorCategoryValidation";

const headers = advisorResponseHeaders;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const parsedId = categoryIdSchema.safeParse((await context.params).id);

  if (!parsedId.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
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
    const category = await updateAdminCategory({
      actorUserId: auth.session.user.id,
      id: parsedId.data,
      input: {
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        sortOrder: parsed.data.sortOrder,
        active: parsed.data.active,
      },
    });

    return Response.json({ category }, { headers });
  } catch (error) {
    return categoryErrorResponse(error);
  }
}

/** Deletes an unused category. A used one answers 400 and must be deactivated. */
export async function DELETE(_request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const parsedId = categoryIdSchema.safeParse((await context.params).id);

  if (!parsedId.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  try {
    await deleteAdminCategory({
      actorUserId: auth.session.user.id,
      id: parsedId.data,
    });

    return Response.json({ status: "deleted" }, { headers });
  } catch (error) {
    return categoryErrorResponse(error);
  }
}
