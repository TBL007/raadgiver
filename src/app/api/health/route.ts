import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

const headers = { "Cache-Control": "no-store" };

/**
 * Liveness probe for nginx and systemd. Only the status is returned; details
 * about the database or the configuration belong in the server log, not in a
 * public response.
 */
export async function GET() {
  try {
    await db.execute(sql`select 1`);

    return Response.json({ status: "ok" }, { headers });
  } catch (error) {
    console.error("Health check failed", error);

    return Response.json({ status: "error" }, { status: 503, headers });
  }
}
