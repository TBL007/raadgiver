import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { adminAuthError, requireAdminRequest } from "@/lib/adminAuth";
import { adminResponseHeaders } from "@/lib/adminApiResponse";
import { getSiteContent } from "@/lib/siteContentService";
import { saveSiteContent } from "@/lib/siteContentService";
import { siteContentSchema } from "@/lib/siteContentValidation";

const headers = adminResponseHeaders;

export async function GET() {
  await connection();

  const auth = await requireAdminRequest();

  if (!auth.ok) {
    return adminAuthError(auth);
  }

  const values = await getSiteContent();

  return Response.json({ values }, { headers });
}

export async function PUT(request: Request) {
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

  const parsed = siteContentSchema.safeParse(body);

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

  await saveSiteContent({
    actorUserId: auth.session.user.id,
    values: parsed.data,
  });

  revalidatePath("/");

  const values = await getSiteContent();

  return Response.json({ values }, { headers });
}
