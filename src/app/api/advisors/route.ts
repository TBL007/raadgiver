import { connection } from "next/server";
import { getPublicAdvisors } from "@/lib/advisorService";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  await connection();
  const advisors = await getPublicAdvisors();

  return Response.json({ advisors }, { headers });
}
