import { connection } from "next/server";
import {
  advisorResponseHeaders,
  validationResponse,
} from "@/lib/advisorApiResponse";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import { getAvailabilityPreview } from "@/lib/advisorAvailabilityService";
import { addDays, eachDate } from "@/lib/availability";
import { toOsloDateString } from "@/lib/time";
import { availabilityPreviewQuerySchema } from "@/lib/advisorAvailabilityValidation";

const headers = advisorResponseHeaders;

export async function GET(request: Request) {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const url = new URL(request.url);
  const parsed = availabilityPreviewQuerySchema.safeParse({
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
  });

  if (!parsed.success) {
    return validationResponse(parsed.error.issues);
  }

  const today = toOsloDateString(new Date());
  const from = parsed.data.from ?? today;
  const to = parsed.data.to ?? addDays(from, 13);
  // The preview is a short glance, not a full calendar export.
  const cappedTo = eachDate(from, to, 31).at(-1) ?? from;

  const days = await getAvailabilityPreview({
    advisorId: auth.advisor.id,
    from,
    to: cappedTo,
  });

  return Response.json({ days }, { headers });
}
