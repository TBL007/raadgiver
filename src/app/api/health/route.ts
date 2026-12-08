import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    await db.execute(sql`select 1`);

    return Response.json(
      { status: "ok", time: new Date().toISOString() },
      { headers },
    );
  } catch (error) {
    console.error("Health check failed", error);

    return Response.json(
      { status: "error", time: new Date().toISOString() },
      { status: 503, headers },
    );
  }
}
