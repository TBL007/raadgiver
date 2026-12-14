import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isDuplicateKeyError } from "./dbErrors";

describe("isDuplicateKeyError", () => {
  it("recognises the driver code and errno", () => {
    assert.equal(isDuplicateKeyError({ code: "ER_DUP_ENTRY" }), true);
    assert.equal(isDuplicateKeyError({ errno: 1062 }), true);
  });

  it("looks through the wrapper drizzle adds", () => {
    assert.equal(
      isDuplicateKeyError({
        message: "Failed query",
        cause: { code: "ER_DUP_ENTRY", errno: 1062 },
      }),
      true,
    );
  });

  it("ignores other errors", () => {
    assert.equal(isDuplicateKeyError(new Error("connection lost")), false);
    assert.equal(isDuplicateKeyError(null), false);
    assert.equal(isDuplicateKeyError({ code: "ER_NO_REFERENCED_ROW" }), false);
  });
});
