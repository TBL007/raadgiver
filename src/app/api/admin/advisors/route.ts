import { connection } from "next/server";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import {
  adminAdvisorErrorResponse,
  adminResponseHeaders,
} from "@/lib/adminApiResponse";
import {
  createAdminAdvisor,
  listAdminAdvisors,
} from "@/lib/adminAdvisorService";
import { advisorCreateSchema } from "@/lib/adminAdvisorValidation";

const headers = adminResponseHeaders;

export async function GET() {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const advisors = await listAdminAdvisors();

  return Response.json({ advisors }, { headers });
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

  const parsed = advisorCreateSchema.safeParse(body);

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
    const advisor = await createAdminAdvisor({
      actorUserId: auth.session.user.id,
      input: parsed.data,
    });

    return Response.json({ advisor }, { status: 201, headers });
  } catch (error) {
    return adminAdvisorErrorResponse(error);
  }
}
