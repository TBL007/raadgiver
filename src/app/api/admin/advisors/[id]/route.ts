import { connection } from "next/server";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import {
  adminAdvisorErrorResponse,
  adminResponseHeaders,
} from "@/lib/adminApiResponse";
import { updateAdminAdvisor } from "@/lib/adminAdvisorService";
import { advisorIdSchema, advisorUpdateSchema } from "@/lib/adminAdvisorValidation";

const headers = adminResponseHeaders;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const parsedId = advisorIdSchema.safeParse((await context.params).id);

  if (!parsedId.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalidJson" }, { status: 400, headers });
  }

  const parsed = advisorUpdateSchema.safeParse(body);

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
    const advisor = await updateAdminAdvisor({
      actorUserId: auth.session.user.id,
      id: parsedId.data,
      input: parsed.data,
    });

    return Response.json({ advisor }, { headers });
  } catch (error) {
    return adminAdvisorErrorResponse(error);
  }
}
