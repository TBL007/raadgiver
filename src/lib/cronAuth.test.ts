import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { requireCronSecret } from "./cronAuth";

const SECRET = "en-hemmelig-cron-verdi";

function request(headers: Record<string, string> = {}): Request {
  return new Request("http://localhost:3000/api/cron/send-outbox", {
    method: "POST",
    headers,
  });
}

function withSecret<T>(value: string | undefined, run: () => T): T {
  const previous = process.env.CRON_SECRET;

  if (value === undefined) {
    delete process.env.CRON_SECRET;
  } else {
    process.env.CRON_SECRET = value;
  }

  try {
    return run();
  } finally {
    if (previous === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = previous;
    }
  }
}

describe("requireCronSecret", () => {
  it("accepts a local request with the right secret", () => {
    withSecret(SECRET, () => {
      assert.equal(
        requireCronSecret(request({ "x-cron-secret": SECRET })),
        true,
      );
    });
  });

  it("rejects a missing secret header", () => {
    withSecret(SECRET, () => {
      assert.equal(requireCronSecret(request()), false);
    });
  });

  it("rejects a wrong secret of the same length", () => {
    withSecret(SECRET, () => {
      const wrong = "x".repeat(SECRET.length);

      assert.equal(requireCronSecret(request({ "x-cron-secret": wrong })), false);
    });
  });

  it("rejects a wrong secret of a different length", () => {
    withSecret(SECRET, () => {
      assert.equal(
        requireCronSecret(request({ "x-cron-secret": `${SECRET}-ekstra` })),
        false,
      );
      assert.equal(requireCronSecret(request({ "x-cron-secret": "kort" })), false);
    });
  });

  it("rejects a proxied request even with the right secret", () => {
    withSecret(SECRET, () => {
      assert.equal(
        requireCronSecret(
          request({
            "x-cron-secret": SECRET,
            "x-forwarded-for": "203.0.113.10",
          }),
        ),
        false,
      );
    });
  });

  it("rejects everything when CRON_SECRET is not configured", () => {
    withSecret(undefined, () => {
      assert.equal(
        requireCronSecret(request({ "x-cron-secret": SECRET })),
        false,
      );
    });
  });
});
