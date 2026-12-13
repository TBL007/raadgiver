import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  locationIdSchema,
  locationRequestSchema,
  locationUpdateSchema,
} from "./locationValidation";

describe("locationRequestSchema", () => {
  it("accepts a name, address and no online link", () => {
    const parsed = locationRequestSchema.safeParse({
      name: "Biblioteket",
      address: "Hamar katedralskole, rom 102",
    });

    assert.equal(parsed.success, true);

    if (parsed.success) {
      assert.equal(parsed.data.onlineUrl, null);
    }
  });

  it("accepts an https link and trims the address", () => {
    const parsed = locationRequestSchema.safeParse({
      name: " Digitalt ",
      address: "  På nett  ",
      onlineUrl: "https://meet.example.com/rom",
    });

    assert.equal(parsed.success, true);

    if (parsed.success) {
      assert.equal(parsed.data.name, "Digitalt");
      assert.equal(parsed.data.address, "På nett");
      assert.equal(parsed.data.onlineUrl, "https://meet.example.com/rom");
    }
  });

  it("turns an empty online link into null", () => {
    const parsed = locationRequestSchema.safeParse({
      name: "Biblioteket",
      address: "Hamar katedralskole",
      onlineUrl: "",
    });

    assert.equal(parsed.success, true);

    if (parsed.success) {
      assert.equal(parsed.data.onlineUrl, null);
    }
  });

  it("rejects a link that is not http or https", () => {
    const parsed = locationRequestSchema.safeParse({
      name: "Biblioteket",
      address: "Hamar katedralskole",
      onlineUrl: "zoom:rom",
    });

    assert.equal(parsed.success, false);

    if (!parsed.success) {
      assert.match(
        parsed.error.issues.map((issue) => issue.message).join(" "),
        /http:\/\/ eller https:\/\//,
      );
    }
  });

  it("rejects a name shorter than two characters", () => {
    const parsed = locationRequestSchema.safeParse({
      name: "A",
      address: "Hamar katedralskole",
    });

    assert.equal(parsed.success, false);
  });
});

describe("locationUpdateSchema", () => {
  it("requires the active flag", () => {
    const missing = locationUpdateSchema.safeParse({
      name: "Biblioteket",
      address: "Hamar katedralskole",
    });
    const complete = locationUpdateSchema.safeParse({
      name: "Biblioteket",
      address: "Hamar katedralskole",
      active: false,
    });

    assert.equal(missing.success, false);
    assert.equal(complete.success, true);
  });
});

describe("locationIdSchema", () => {
  it("accepts a positive integer from a route param", () => {
    const parsed = locationIdSchema.safeParse("12");

    assert.equal(parsed.success, true);

    if (parsed.success) {
      assert.equal(parsed.data, 12);
    }
  });

  it("rejects zero, negative and non-numeric ids", () => {
    for (const value of ["0", "-3", "abc"]) {
      assert.equal(locationIdSchema.safeParse(value).success, false);
    }
  });
});
