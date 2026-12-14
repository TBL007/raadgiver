import { z } from "zod";
import { availabilityExceptionTypeValues } from "@/db/schema";

const dateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Skriv datoen som ÅÅÅÅ-MM-DD." })
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
    error: "Datoen finnes ikke.",
  });

const startMinuteSchema = z
  .number({ error: "Velg starttid." })
  .int()
  .min(0, { error: "Starttiden er ugyldig." })
  .max(1425, { error: "Starttiden er ugyldig." })
  .multipleOf(15, { error: "Tiden må følge 15-minutters intervaller." });

const endMinuteSchema = z
  .number({ error: "Velg sluttid." })
  .int()
  .min(15, { error: "Sluttiden er ugyldig." })
  .max(1440, { error: "Sluttiden er ugyldig." })
  .multipleOf(15, { error: "Tiden må følge 15-minutters intervaller." });

const locationIdSchema = z
  .number({ error: "Velg et sted." })
  .int()
  .positive({ error: "Velg et sted." });

const affectedActionSchema = z
  .enum(["keep", "cancel"], { error: "Ugyldig valg for berørte timer." })
  .optional();

function addRangeIssues(
  value: {
    startMinute?: number | null;
    endMinute?: number | null;
    validFrom?: string | null;
    validTo?: string | null;
  },
  context: z.RefinementCtx,
): void {
  if (
    value.startMinute != null &&
    value.endMinute != null &&
    value.endMinute <= value.startMinute
  ) {
    context.addIssue({
      code: "custom",
      path: ["endMinute"],
      message: "Sluttiden må være etter starttiden.",
    });
  }

  if (
    value.validFrom &&
    value.validTo &&
    value.validTo < value.validFrom
  ) {
    context.addIssue({
      code: "custom",
      path: ["validTo"],
      message: "Gyldig til kan ikke være før gyldig fra.",
    });
  }
}

const ruleFields = z.object({
  weekday: z
    .number({ error: "Velg ukedag." })
    .int()
    .min(1, { error: "Velg ukedag." })
    .max(7, { error: "Velg ukedag." }),
  startMinute: startMinuteSchema,
  endMinute: endMinuteSchema,
  locationId: locationIdSchema,
  validFrom: dateSchema.nullable().optional(),
  validTo: dateSchema.nullable().optional(),
  active: z.boolean().optional().default(true),
});

/** Body for creating or replacing a weekly availability rule. */
export const ruleRequestSchema = ruleFields
  .extend({ affectedAction: affectedActionSchema })
  .superRefine(addRangeIssues);

const exceptionFields = z.object({
  date: dateSchema,
  type: z.enum(availabilityExceptionTypeValues, {
    error: "Velg hva slags unntak dette er.",
  }),
  startMinute: startMinuteSchema.nullable().optional(),
  endMinute: endMinuteSchema.nullable().optional(),
  locationId: locationIdSchema.nullable().optional(),
  note: z
    .string()
    .trim()
    .max(255, { error: "Notatet kan ha maks 255 tegn." })
    .nullable()
    .optional(),
});

/** Body for creating or replacing a single-day exception. */
export const exceptionRequestSchema = exceptionFields
  .extend({ affectedAction: affectedActionSchema })
  .superRefine((value, context) => {
    addRangeIssues(value, context);

    if (value.type === "extra") {
      if (value.startMinute == null || value.endMinute == null) {
        context.addIssue({
          code: "custom",
          path: ["startMinute"],
          message: "Ekstra tid må ha både start- og sluttid.",
        });
      }

      if (value.locationId == null) {
        context.addIssue({
          code: "custom",
          path: ["locationId"],
          message: "Ekstra tid må ha et sted.",
        });
      }
    }

    if (value.type === "blocked") {
      const hasStart = value.startMinute != null;
      const hasEnd = value.endMinute != null;

      if (hasStart !== hasEnd) {
        context.addIssue({
          code: "custom",
          path: [hasStart ? "endMinute" : "startMinute"],
          message: "Fyll ut både fra og til, eller la begge stå tomme.",
        });
      }
    }

    if (value.type === "locationOverride") {
      if (value.startMinute != null || value.endMinute != null) {
        context.addIssue({
          code: "custom",
          path: ["startMinute"],
          message: "Byttet sted gjelder hele dagen og tar ingen klokkeslett.",
        });
      }

      if (value.locationId == null) {
        context.addIssue({
          code: "custom",
          path: ["locationId"],
          message: "Velg stedet timene skal flyttes til.",
        });
      }
    }
  });

/** `[id]` on the availability endpoints. */
export const availabilityIdSchema = z.coerce
  .number({ error: "Ugyldig id." })
  .int()
  .positive({ error: "Ugyldig id." });

/** `?affectedAction=` on delete endpoints. */
export const affectedActionQuerySchema = z.object({
  affectedAction: affectedActionSchema,
});

const previewDateSchema = dateSchema.optional();

/** Query for `GET /api/advisor/availability-preview`. */
export const availabilityPreviewQuerySchema = z
  .object({
    from: previewDateSchema,
    to: previewDateSchema,
  })
  .refine(
    (value) => !value.from || !value.to || value.to >= value.from,
    { error: "Sluttdatoen kan ikke være før startdatoen.", path: ["to"] },
  );
