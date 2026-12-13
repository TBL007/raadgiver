import { z } from "zod";

/** Body for replacing the advisor's category selection. */
export const advisorCategorySelectionSchema = z.object({
  categoryIds: z
    .array(z.number().int().positive({ error: "Ugyldig kategori." }), {
      error: "Velg minst én kategori.",
    })
    .min(1, { error: "Velg minst én kategori." })
    .max(50, { error: "Velg maks 50 kategorier." }),
});

/** Body for creating a shared category. */
export const categoryRequestSchema = z.object({
  name: z
    .string({ error: "Skriv inn et navn på kategorien." })
    .trim()
    .min(2, { error: "Navnet må ha minst 2 tegn." })
    .max(120, { error: "Navnet kan ha maks 120 tegn." }),
  description: z
    .string()
    .trim()
    .max(500, { error: "Beskrivelsen kan ha maks 500 tegn." })
    .nullable()
    .optional(),
});

/** Body for the admin create and edit of a shared category. */
export const adminCategorySchema = categoryRequestSchema.extend({
  sortOrder: z
    .number({ error: "Sorteringen må være et tall." })
    .int()
    .min(0, { error: "Sorteringen kan ikke være negativ." })
    .max(100000)
    .optional()
    .default(0),
  active: z.boolean().optional().default(true),
});

/** `[id]` on the admin category endpoints. */
export const categoryIdSchema = z.coerce
  .number({ error: "Ugyldig id." })
  .int()
  .positive({ error: "Ugyldig id." });
