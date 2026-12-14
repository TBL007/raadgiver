import { connection } from "next/server";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import { adminResponseHeaders } from "@/lib/adminApiResponse";
import { revalidatePath } from "next/cache";
import {
  createResourceTopic,
  listAdminResourceData,
} from "@/lib/adminResourceService";
import { resourceTopicSchema } from "@/lib/adminResourceValidation";
import { categoryErrorResponse } from "@/lib/advisorApiResponse";

const headers = adminResponseHeaders;

export async function GET() {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const data = await listAdminResourceData();

  return Response.json(data, { headers });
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
    await createResourceTopic({
      actorUserId: auth.session.user.id,
      input: {
        ...parsed.data,
        description: parsed.data.description ?? null,
      },
    });

    revalidatePath("/ressurser");

    return Response.json({ status: "created" }, { status: 201, headers });
  } catch (error) {
    return categoryErrorResponse(error);
  }
}
