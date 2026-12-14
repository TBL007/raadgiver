import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  OTP_SEND_MAX_PER_EMAIL,
  OTP_SEND_WINDOW_MS,
  consumeOtpSend,
  resetOtpSendLimit,
} from "./otpRateLimit";

describe("per-email login code limit", () => {
  beforeEach(() => {
    resetOtpSendLimit();
  });

  it("allows three codes per minute", () => {
    const now = Date.parse("2026-12-11T10:00:00.000Z");

    for (let attempt = 0; attempt < OTP_SEND_MAX_PER_EMAIL; attempt += 1) {
      assert.equal(consumeOtpSend("Elev@Example.test", now + attempt), true);
    }

    assert.equal(consumeOtpSend("elev@example.test", now + 500), false);
  });

  it("opens the bucket again after the window", () => {
    const now = Date.parse("2026-12-11T10:00:00.000Z");

    for (let attempt = 0; attempt < OTP_SEND_MAX_PER_EMAIL; attempt += 1) {
      assert.equal(consumeOtpSend("elev@example.test", now), true);
    }

    assert.equal(
      consumeOtpSend("elev@example.test", now + OTP_SEND_WINDOW_MS - 1),
      false,
    );
    assert.equal(
      consumeOtpSend("elev@example.test", now + OTP_SEND_WINDOW_MS),
      true,
    );
  });

  it("keeps addresses in separate buckets", () => {
    const now = Date.parse("2026-12-11T10:00:00.000Z");

    for (let attempt = 0; attempt < OTP_SEND_MAX_PER_EMAIL; attempt += 1) {
      assert.equal(consumeOtpSend("en@example.test", now), true);
    }

    assert.equal(consumeOtpSend("to@example.test", now), true);
  });
});
