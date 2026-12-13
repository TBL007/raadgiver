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

  it("accepts a proxied local request that Next marked as loopback", () => {
    withSecret(SECRET, () => {
      assert.equal(
        requireCronSecret(
          request({
            "x-cron-secret": SECRET,
            "x-forwarded-for": "::1",
          }),
        ),
        true,
      );
      assert.equal(
        requireCronSecret(
          request({
            "x-cron-secret": SECRET,
            "x-forwarded-for": "127.0.0.1",
          }),
        ),
        true,
      );
    });
  });

  it("rejects a request that came through the proxy", () => {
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
      assert.equal(
        requireCronSecret(
          request({
            "x-cron-secret": SECRET,
            "x-forwarded-for": "203.0.113.10, 198.51.100.4",
          }),
        ),
        false,
      );
    });
  });

  it("rejects a spoofed loopback followed by the real address", () => {
    withSecret(SECRET, () => {
      assert.equal(
        requireCronSecret(
          request({
            "x-cron-secret": SECRET,
            "x-forwarded-for": "127.0.0.1, 203.0.113.10",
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
