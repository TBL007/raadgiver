import { connection } from "next/server";
import {
  advisorResponseHeaders,
  locationErrorResponse,
  validationResponse,
} from "@/lib/advisorApiResponse";
import { advisorAuthError, requireAdvisorRequest } from "@/lib/advisorAuth";
import { updateLocation } from "@/lib/locationService";
import { locationIdSchema, locationUpdateSchema } from "@/lib/locationValidation";
import { reconcileLocationForAllAdvisors } from "@/lib/locationSync";

const headers = advisorResponseHeaders;

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * Edits a shared location. After the change every advisor who uses it gets
 * their future bookings re-checked, so students are told about a moved place.
 */
export async function PATCH(request: Request, context: RouteContext) {
  await connection();

  const auth = await requireAdvisorRequest();

  if (!auth.ok) {
    return advisorAuthError(auth);
  }

  const parsedId = locationIdSchema.safeParse((await context.params).id);

  if (!parsedId.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalidJson" }, { status: 400, headers });
  }

  const parsed = locationUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return validationResponse(parsed.error.issues);
  }

  try {
    const location = await updateLocation({
      actorUserId: auth.session.user.id,
      id: parsedId.data,
      input: {
        name: parsed.data.name,
        address: parsed.data.address,
        onlineUrl: parsed.data.onlineUrl ?? null,
        active: parsed.data.active,
      },
    });

    await reconcileLocationForAllAdvisors(location.id);

    return Response.json({ location }, { headers });
  } catch (error) {
    return locationErrorResponse(error);
  }
}
