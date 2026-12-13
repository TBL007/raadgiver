import { AdvisorBookingError } from "@/lib/advisorBookingService";

export const adminResponseHeaders = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
} as const;

/** Maps booking errors to the shared `{ error }` format. */
export function adminBookingErrorResponse(error: unknown): Response {
  if (error instanceof AdvisorBookingError) {
    const status =
      error.code === "notFound"
        ? 404
        : error.code === "reminderTooSoon"
          ? 429
          : 409;

    return Response.json(
      { error: error.code },
      { status, headers: adminResponseHeaders },
    );
  }

  console.error("Admin booking action failed", error);

  return Response.json(
    { error: "internalError" },
    { status: 500, headers: adminResponseHeaders },
  );
}
