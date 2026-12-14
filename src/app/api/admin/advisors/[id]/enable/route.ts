import { connection } from "next/server";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import {
  adminAdvisorErrorResponse,
  adminResponseHeaders,
} from "@/lib/adminApiResponse";
import { setAdminAdvisorActive } from "@/lib/adminAdvisorService";
import { advisorIdSchema } from "@/lib/adminAdvisorValidation";

const headers = adminResponseHeaders;

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Turns an advisor back on. No data is deleted when disabling. */
export async function POST(_request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const parsedId = advisorIdSchema.safeParse((await context.params).id);

  if (!parsedId.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  try {
    const result = await setAdminAdvisorActive({
      actorUserId: auth.session.user.id,
      id: parsedId.data,
      active: true,
    });

    return Response.json(result, { headers });
  } catch (error) {
    return adminAdvisorErrorResponse(error);
  }
}
