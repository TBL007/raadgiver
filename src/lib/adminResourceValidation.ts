import { z } from "zod";
import { resourceTypeValues } from "@/db/schema";

const urlSchema = z
  .string({ error: "Skriv inn en lenke." })
  .trim()
  .max(500, { error: "Lenken kan ha maks 500 tegn." })
  .refine((value) => /^https?:\/\/\S+$/i.test(value), {
    error: "Lenken må starte med http:// eller https://.",
  });

const sortOrderSchema = z
  .number({ error: "Sorteringen må være et tall." })
  .int()
  .min(0, { error: "Sorteringen kan ikke være negativ." })
  .max(100000)
  .optional()
  .default(0);

/** Body for creating or editing a resource topic. */
export const resourceTopicSchema = z.object({
  name: z
    .string({ error: "Skriv inn et navn." })
    .trim()
    .min(2, { error: "Navnet må ha minst 2 tegn." })
    .max(120, { error: "Navnet kan ha maks 120 tegn." }),
  slug: z
    .string({ error: "Skriv inn en kortnavn." })
    .trim()
    .min(2, { error: "Kortnavnet må ha minst 2 tegn." })
    .max(80, { error: "Kortnavnet kan ha maks 80 tegn." })
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
      error: "Kortnavnet kan ha små bokstaver, tall og bindestrek.",
    }),
  description: z
    .string()
    .trim()
    .max(500, { error: "Beskrivelsen kan ha maks 500 tegn." })
    .nullable()
    .optional()
    .transform((value) => (value ? value : null)),
  sortOrder: sortOrderSchema,
  active: z.boolean().optional().default(true),
});

/** Body for creating or editing a resource. */
export const resourceSchema = z.object({
  topicId: z
    .number({ error: "Velg et tema." })
    .int()
    .positive({ error: "Velg et tema." }),
  title: z
    .string({ error: "Skriv inn en tittel." })
    .trim()
    .min(2, { error: "Tittelen må ha minst 2 tegn." })
    .max(200, { error: "Tittelen kan ha maks 200 tegn." }),
  description: z
    .string({ error: "Skriv inn en beskrivelse." })
    .trim()
    .min(2, { error: "Beskrivelsen må ha minst 2 tegn." })
    .max(1000, { error: "Beskrivelsen kan ha maks 1000 tegn." }),
  url: urlSchema,
  provider: z
    .string({ error: "Skriv inn utgiver." })
    .trim()
    .min(2, { error: "Utgiveren må ha minst 2 tegn." })
    .max(120, { error: "Utgiveren kan ha maks 120 tegn." }),
  type: z.enum(resourceTypeValues, { error: "Velg en type." }).optional().default("guide"),
  sortOrder: sortOrderSchema,
  active: z.boolean().optional().default(true),
});

/** `[id]` on the admin resource endpoints. */
export const resourceIdSchema = z.coerce
  .number({ error: "Ugyldig id." })
  .int()
  .positive({ error: "Ugyldig id." });
