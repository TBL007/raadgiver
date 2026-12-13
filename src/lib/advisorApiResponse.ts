import { AvailabilityError, AvailabilityImpactError } from "@/lib/advisorAvailabilityService";
import { AdvisorCategoryError } from "@/lib/advisorCategoryService";
import { LocationError } from "@/lib/locationService";

export const advisorResponseHeaders = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
} as const;

/** Norwegian input errors from Zod. */
export function validationResponse(
  issues: Array<{ path: PropertyKey[]; message: string }>,
): Response {
  return Response.json(
    {
      error: "invalidRequest",
      issues: issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    },
    { status: 400, headers: advisorResponseHeaders },
  );
}

/** Maps availability service errors to API responses. */
export function availabilityErrorResponse(error: unknown): Response {
  if (error instanceof AvailabilityImpactError) {
    return Response.json(
      { error: "affectedBookings", bookings: error.bookings },
      { status: 409, headers: advisorResponseHeaders },
    );
  }

  if (error instanceof AvailabilityError) {
    const status =
      error.code === "notFound"
        ? 404
        : error.code === "duplicate"
          ? 409
          : 400;

    return Response.json(
      { error: error.code },
      { status, headers: advisorResponseHeaders },
    );
  }

  console.error("Availability change failed", error);

  return Response.json(
    { error: "internalError" },
    { status: 500, headers: advisorResponseHeaders },
  );
}

/** Maps category service errors to API responses. */
export function categoryErrorResponse(error: unknown): Response {
  if (error instanceof AdvisorCategoryError) {
    const status =
      error.code === "notFound"
        ? 404
        : error.code === "duplicate"
          ? 409
          : 400;

    return Response.json(
      { error: error.code },
      { status, headers: advisorResponseHeaders },
    );
  }

  console.error("Category change failed", error);

  return Response.json(
    { error: "internalError" },
    { status: 500, headers: advisorResponseHeaders },
  );
}

/** Maps location service errors to API responses. */
export function locationErrorResponse(error: unknown): Response {
  if (error instanceof LocationError) {
    const status =
      error.code === "notFound"
        ? 404
        : error.code === "duplicate"
          ? 409
          : error.code === "inUse"
            ? 409
            : 400;

    return Response.json(
      {
        error: error.code,
        ...(error.usageCount !== undefined
          ? { usageCount: error.usageCount }
          : {}),
      },
      { status, headers: advisorResponseHeaders },
    );
  }

  console.error("Location change failed", error);

  return Response.json(
    { error: "internalError" },
    { status: 500, headers: advisorResponseHeaders },
  );
}
