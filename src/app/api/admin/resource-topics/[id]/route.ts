import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import { adminResponseHeaders } from "@/lib/adminApiResponse";
import {
  deleteResourceTopic,
  updateResourceTopic,
} from "@/lib/adminResourceService";
import { resourceIdSchema, resourceTopicSchema } from "@/lib/adminResourceValidation";
import { categoryErrorResponse } from "@/lib/advisorApiResponse";

const headers = adminResponseHeaders;

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function parseId(context: RouteContext): Promise<number | null> {
  const parsed = resourceIdSchema.safeParse((await context.params).id);

  return parsed.success ? parsed.data : null;
}

export async function PATCH(request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const id = await parseId(context);

  if (id === null) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalidJson" }, { status: 400, headers });
  }

  const parsed = resourceTopicSchema.safeParse(body);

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
    await updateResourceTopic({
      actorUserId: auth.session.user.id,
      id,
      input: {
        ...parsed.data,
        description: parsed.data.description ?? null,
      },
    });

    revalidatePath("/ressurser");

    return Response.json({ status: "updated" }, { headers });
  } catch (error) {
    return categoryErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const id = await parseId(context);

  if (id === null) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  try {
    await deleteResourceTopic({
      actorUserId: auth.session.user.id,
      id,
    });

    revalidatePath("/ressurser");

    return Response.json({ status: "deleted" }, { headers });
  } catch (error) {
    return categoryErrorResponse(error);
  }
}
