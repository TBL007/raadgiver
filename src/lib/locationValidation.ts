import { z } from "zod";

/** Optional http(s) link to a video meeting. An empty field means none. */
const onlineUrlSchema = z
  .string()
  .trim()
  .max(500, { error: "Lenken kan ha maks 500 tegn." })
  .nullable()
  .optional()
  .transform((value) => (value ? value : null))
  .refine((value) => value === null || /^https?:\/\/\S+$/i.test(value), {
    error: "Lenken må starte med http:// eller https://.",
  });

/** Body for creating a location. */
export const locationRequestSchema = z.object({
  name: z
    .string({ error: "Skriv inn et navn på stedet." })
    .trim()
    .min(2, { error: "Navnet må ha minst 2 tegn." })
    .max(120, { error: "Navnet kan ha maks 120 tegn." }),
  address: z
    .string({ error: "Skriv inn en adresse." })
    .trim()
    .min(2, { error: "Adressen må ha minst 2 tegn." })
    .max(255, { error: "Adressen kan ha maks 255 tegn." }),
  onlineUrl: onlineUrlSchema,
});

/** Body for editing a location. */
export const locationUpdateSchema = locationRequestSchema.extend({
  active: z.boolean({ error: "Velg om stedet er aktivt." }),
});

/** `[id]` on the location endpoints. */
export const locationIdSchema = z.coerce
  .number({ error: "Ugyldig id." })
  .int()
  .positive({ error: "Ugyldig id." });
