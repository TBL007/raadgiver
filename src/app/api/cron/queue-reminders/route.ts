import { connection } from "next/server";
import { requireCronSecret } from "@/lib/cronAuth";
import { queueMissedReminders } from "@/lib/outbox";

const headers = { "Cache-Control": "no-store" };

/**
 * Safety net for reminders that were never queued. A normal booking already
 * has its reminder row, so this usually returns `{ "queued": 0, "checked": n }`.
 */
export async function POST(request: Request) {
  if (!requireCronSecret(request)) {
    return new Response(null, { status: 404 });
  }

  await connection();

  try {
    const result = await queueMissedReminders();

    return Response.json(result, { headers });
  } catch (error) {
    console.error("[cron] queue-reminders failed", error);

    return new Response(null, { status: 500 });
  }
}
