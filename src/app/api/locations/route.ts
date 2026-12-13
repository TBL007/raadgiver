import { connection } from "next/server";
import {
  advisorResponseHeaders,
  locationErrorResponse,
  validationResponse,
} from "@/lib/advisorApiResponse";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import { createLocation, listLocations } from "@/lib/locationService";
import { locationRequestSchema } from "@/lib/locationValidation";

const headers = advisorResponseHeaders;

export async function GET() {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const locations = await listLocations();

  return Response.json({ locations }, { headers });
}

export async function POST(request: Request) {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalidJson" }, { status: 400, headers });
  }

  const parsed = locationRequestSchema.safeParse(body);

  if (!parsed.success) {
    return validationResponse(parsed.error.issues);
  }

  try {
    const location = await createLocation({
      actorUserId: auth.session.user.id,
      input: {
        name: parsed.data.name,
        address: parsed.data.address,
        onlineUrl: parsed.data.onlineUrl ?? null,
      },
    });

    return Response.json({ location }, { status: 201, headers });
  } catch (error) {
    return locationErrorResponse(error);
  }
}
