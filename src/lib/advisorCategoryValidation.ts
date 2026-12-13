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
