import { connection } from "next/server";
import { requireCronSecret } from "@/lib/cronAuth";
import { processOutbox } from "@/lib/outbox";

const headers = { "Cache-Control": "no-store" };

/**
 * Called by cron every minute. The secret header and the loopback check on
 * `x-forwarded-for` keep the route to the server itself, and a 404 means the
 * endpoint is not advertised to the public.
 */
export async function POST(request: Request) {
  if (!requireCronSecret(request)) {
    return new Response(null, { status: 404 });
  }

  await connection();

  try {
    const result = await processOutbox({ limit: 50 });

    return Response.json(result, { headers });
  } catch (error) {
    console.error("[cron] send-outbox failed", error);

    return new Response(null, { status: 500 });
  }
}
