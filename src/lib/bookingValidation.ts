import { z } from "zod";
import { BOOKING_DURATIONS } from "@/lib/availability";

/**
 * Shared validation for a booking request. The client uses it for immediate
 * field errors, the route handler uses it as the authoritative check. All
 * messages are Norwegian because they are shown to the student.
 */
export const bookingRequestSchema = z.object({
  advisorId: z.coerce
    .number({ error: "Du må velge en rådgiver." })
    .int()
    .positive({ error: "Du må velge en rådgiver." }),
  categoryId: z.coerce
    .number({ error: "Du må velge en kategori." })
    .int()
    .positive({ error: "Du må velge en kategori." }),
  startAt: z
    .string({ error: "Du må velge en ledig tid." })
    .trim()
    .min(1, { error: "Du må velge en ledig tid." }),
  durationMinutes: z.coerce
    .number({ error: "Du må velge en lengde på timen." })
    .int()
    .refine((value) => (BOOKING_DURATIONS as readonly number[]).includes(value), {
      error: "Lengden må være 15, 30 eller 45 minutter.",
    }),
  studentName: z
    .string({ error: "Du må fylle inn navn." })
    .trim()
    .min(2, { error: "Navnet må ha minst to tegn." })
    .max(120, { error: "Navnet kan ha maks 120 tegn." }),
  studentEmail: z
    .string({ error: "Du må fylle inn e-post." })
    .trim()
    .email({ error: "Skriv inn en gyldig e-postadresse." })
    .max(320, { error: "E-postadressen er for lang." }),
  reason: z
    .string()
    .trim()
    .max(500, { error: "Grunnen kan ha maks 500 tegn." })
    .optional()
    .or(z.literal("")),
});

export type BookingRequest = z.infer<typeof bookingRequestSchema>;

/** Turns a Zod error into `field -> message` pairs for the UI. */
export function fieldErrorsFromZod(
  error: z.ZodError,
): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const issue of error.issues) {
    const field = issue.path.join(".");

    if (!errors[field]) {
      errors[field] = issue.message;
    }
  }

  return errors;
}
