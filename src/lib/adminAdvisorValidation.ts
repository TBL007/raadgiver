import { z } from "zod";

const emailSchema = z
  .string({ error: "Skriv inn en e-postadresse." })
  .trim()
  .toLowerCase()
  .max(320, { error: "E-postadressen er for lang." })
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { error: "Skriv en gyldig e-postadresse." });

const nameSchema = z
  .string({ error: "Skriv inn et navn." })
  .trim()
  .min(2, { error: "Navnet må ha minst 2 tegn." })
  .max(255, { error: "Navnet kan ha maks 255 tegn." });

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, { error: message })
    .nullable()
    .optional()
    .transform((value) => (value ? value : null));

const photoUrlSchema = z
  .string()
  .trim()
  .max(500, { error: "Lenken kan ha maks 500 tegn." })
  .nullable()
  .optional()
  .transform((value) => (value ? value : null))
  .refine(
    (value) =>
      value === null || /^https?:\/\/\S+$/i.test(value) || value.startsWith("/"),
    { error: "Bildelenken må være en http(s)-adresse eller en sti som starter med /." },
  );

const advisorFields = {
  name: nameSchema,
  displayName: optionalText(255, "Visningsnavnet kan ha maks 255 tegn."),
  title: z
    .string()
    .trim()
    .max(120, { error: "Tittelen kan ha maks 120 tegn." })
    .optional()
    .default("Rådgiver"),
  description: optionalText(2000, "Beskrivelsen kan ha maks 2000 tegn."),
  phone: optionalText(32, "Telefonnummeret kan ha maks 32 tegn."),
  publicEmail: z
    .union([emailSchema, z.literal(""), z.null()])
    .optional()
    .transform((value) => (value ? value : null)),
  photoUrl: photoUrlSchema,
  sortOrder: z
    .number({ error: "Sorteringen må være et tall." })
    .int()
    .min(0, { error: "Sorteringen kan ikke være negativ." })
    .max(100000)
    .optional()
    .default(0),
};

/** Body for creating an advisor account and profile. */
export const advisorCreateSchema = z.object({
  email: emailSchema,
  ...advisorFields,
});

/** Body for editing a profile. The login email has its own endpoint. */
export const advisorUpdateSchema = z.object(advisorFields);

/** Body for changing the login email. */
export const advisorEmailSchema = z.object({
  email: emailSchema,
});

/** Body for disabling an advisor with future bookings. */
export const advisorDisableSchema = z.object({
  affectedAction: z
    .enum(["keep", "cancel"], { error: "Ugyldig valg for fremtidige timer." })
    .optional(),
});

/** Body for moving an advisor up or down in the list. */
export const advisorMoveSchema = z.object({
  direction: z.enum(["up", "down"], { error: "Velg opp eller ned." }),
});

/** `[id]` on the admin advisor endpoints. */
export const advisorIdSchema = z.coerce
  .number({ error: "Ugyldig id." })
  .int()
  .positive({ error: "Ugyldig id." });
