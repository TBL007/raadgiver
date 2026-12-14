import { connection } from "next/server";
import { z } from "zod";
import {
  getAdvisorCategories,
  getPublicAdvisorById,
} from "@/lib/advisorService";

const headers = { "Cache-Control": "no-store" };
const idSchema = z.coerce.number().int().positive();

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await connection();
  const parsed = idSchema.safeParse((await params).id);

  if (!parsed.success) {
    return Response.json(
      { error: "invalidAdvisorId" },
      { status: 400, headers },
    );
  }

  const advisor = await getPublicAdvisorById(parsed.data);

  if (!advisor) {
    return Response.json(
      { error: "advisorNotFound" },
      { status: 404, headers },
    );
  }

  const categories = await getAdvisorCategories(parsed.data);

  return Response.json({ advisorId: parsed.data, categories }, { headers });
}
