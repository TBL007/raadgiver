import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bookingRequestSchema, fieldErrorsFromZod } from "./bookingValidation";

const valid = {
  advisorId: 1,
  categoryId: 1,
  startAt: "2026-12-07T08:00:00.000Z",
  durationMinutes: 30,
  studentName: "Kari Elev",
  studentEmail: "kari@example.test",
  reason: "",
};

describe("bookingRequestSchema", () => {
  it("accepts a complete, valid request", () => {
    const parsed = bookingRequestSchema.safeParse(valid);

    assert.equal(parsed.success, true);
  });

  it("requires an advisor and a category", () => {
    const missingAdvisor = bookingRequestSchema.safeParse({
      ...valid,
      advisorId: undefined,
    });
    const missingCategory = bookingRequestSchema.safeParse({
      ...valid,
      categoryId: undefined,
    });

    assert.equal(missingAdvisor.success, false);
    assert.equal(missingCategory.success, false);
  });

  it("rejects durations outside 15, 30 and 45 minutes", () => {
    const parsed = bookingRequestSchema.safeParse({
      ...valid,
      durationMinutes: 60,
    });

    assert.equal(parsed.success, false);
  });

  it("rejects an invalid email address with a Norwegian message", () => {
    const parsed = bookingRequestSchema.safeParse({
      ...valid,
      studentEmail: "ikke-en-epost",
    });

    assert.equal(parsed.success, false);

    if (!parsed.success) {
      const errors = fieldErrorsFromZod(parsed.error);

      assert.equal(errors.studentEmail, "Skriv inn en gyldig e-postadresse.");
    }
  });

  it("caps the reason at 500 characters", () => {
    const parsed = bookingRequestSchema.safeParse({
      ...valid,
      reason: "a".repeat(501),
    });

    assert.equal(parsed.success, false);
  });
});
