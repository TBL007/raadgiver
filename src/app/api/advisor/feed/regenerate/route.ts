import { connection } from "next/server";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import { regenerateFeedToken } from "@/lib/advisorBookingService";

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

export async function POST() {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const token = await regenerateFeedToken({
    advisorId: auth.advisor.id,
    actorUserId: auth.session.user.id,
  });

  return Response.json({ token }, { headers });
}
