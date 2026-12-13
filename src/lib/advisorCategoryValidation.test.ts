import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  advisorCategorySelectionSchema,
  categoryRequestSchema,
} from "./advisorCategoryValidation";

describe("advisorCategorySelectionSchema", () => {
  it("accepts a non-empty list of category ids", () => {
    const parsed = advisorCategorySelectionSchema.safeParse({
      categoryIds: [1, 2, 3],
    });

    assert.equal(parsed.success, true);

    if (parsed.success) {
      assert.deepEqual(parsed.data.categoryIds, [1, 2, 3]);
    }
  });

  it("rejects an empty list because an advisor must offer at least one category", () => {
    const parsed = advisorCategorySelectionSchema.safeParse({
      categoryIds: [],
    });

    assert.equal(parsed.success, false);

    if (!parsed.success) {
      assert.match(
        parsed.error.issues.map((issue) => issue.message).join(" "),
        /Velg minst én kategori/,
      );
    }
  });

  it("rejects invalid ids", () => {
    const parsed = advisorCategorySelectionSchema.safeParse({
      categoryIds: [0, -1, "one"],
    });

    assert.equal(parsed.success, false);
  });
});

describe("categoryRequestSchema", () => {
  it("accepts a category with name and description", () => {
    const parsed = categoryRequestSchema.safeParse({
      name: "Sosialpedagogisk rådgivning",
      description: "Hjelp med trivsel, motivasjon eller personlige utfordringer.",
    });

    assert.equal(parsed.success, true);
  });

  it("trims name and accepts null description", () => {
    const parsed = categoryRequestSchema.safeParse({
      name: "  Karriere  ",
      description: null,
    });

    assert.equal(parsed.success, true);

    if (parsed.success) {
      assert.equal(parsed.data.name, "Karriere");
      assert.equal(parsed.data.description, null);
    }
  });

  it("rejects names shorter than 2 characters", () => {
    const parsed = categoryRequestSchema.safeParse({
      name: "A",
    });

    assert.equal(parsed.success, false);

    if (!parsed.success) {
      assert.match(
        parsed.error.issues.map((issue) => issue.message).join(" "),
        /Navnet må ha minst 2 tegn/,
      );
    }
  });

  it("rejects descriptions exceeding 500 characters", () => {
    const parsed = categoryRequestSchema.safeParse({
      name: "Utdanning",
      description: "x".repeat(501),
    });

    assert.equal(parsed.success, false);
  });
});
