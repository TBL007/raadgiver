import { connection } from "next/server";
import { requireCronSecret } from "@/lib/cronAuth";
import { cleanupOldData } from "@/lib/outbox";

const headers = { "Cache-Control": "no-store" };

/**
 * Weekly retention job. Removes bookings that ended more than
 * RETENTION_MONTHS ago, old outbox history, expired sessions and expired
 * login codes. Writes one audit row with no actor.
 */
export async function POST(request: Request) {
  if (!requireCronSecret(request)) {
    return new Response(null, { status: 404 });
  }

  await connection();

  try {
    const result = await cleanupOldData();

    return Response.json(result, { headers });
  } catch (error) {
    console.error("[cron] cleanup failed", error);

    return new Response(null, { status: 500 });
  }
}
