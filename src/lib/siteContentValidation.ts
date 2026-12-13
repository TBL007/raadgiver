import { z } from "zod";

/**
 * Front page texts. Empty is allowed: it restores the built-in default.
 * The values are plain text and are rendered as text, never as HTML.
 */
export const siteContentSchema = z.object({
  heroIntro: z
    .string({ error: "Skriv inn en tekst." })
    .trim()
    .max(300, { error: "Ingressen kan ha maks 300 tegn." }),
  socialCallout: z
    .string({ error: "Skriv inn en tekst." })
    .trim()
    .max(600, { error: "Feltet kan ha maks 600 tegn." }),
  contactNote: z
    .string({ error: "Skriv inn en tekst." })
    .trim()
    .max(300, { error: "Kontaktnotatet kan ha maks 300 tegn." }),
});
