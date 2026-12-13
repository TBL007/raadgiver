import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  decryptToken,
  encryptToken,
  getTokenEncryptionKey,
} from "./tokenCrypto";

const TEST_KEY = Buffer.alloc(32, 7).toString("base64");

function withKey<T>(value: string | undefined, run: () => T): T {
  const previous = process.env.TOKEN_ENCRYPTION_KEY;

  if (value === undefined) {
    delete process.env.TOKEN_ENCRYPTION_KEY;
  } else {
    process.env.TOKEN_ENCRYPTION_KEY = value;
  }

  try {
    return run();
  } finally {
    if (previous === undefined) {
      delete process.env.TOKEN_ENCRYPTION_KEY;
    } else {
      process.env.TOKEN_ENCRYPTION_KEY = previous;
    }
  }
}

describe("token encryption", () => {
  it("round-trips a management token", () => {
    withKey(TEST_KEY, () => {
      const token = "personlig-token-som-skal-kunne-leses-igjen";

      assert.equal(decryptToken(encryptToken(token)), token);
    });
  });

  it("uses a fresh iv for every encryption", () => {
    withKey(TEST_KEY, () => {
      const token = "samme-token-to-ganger";

      assert.notEqual(encryptToken(token), encryptToken(token));
    });
  });

  it("does not contain the plain token in the stored value", () => {
    withKey(TEST_KEY, () => {
      const token = "hemmelig-token-1234567890";

      assert.ok(!encryptToken(token).includes(token));
    });
  });

  it("stores iv, tag and cipher as base64url parts", () => {
    withKey(TEST_KEY, () => {
      const parts = encryptToken("token").split(".");

      assert.equal(parts.length, 3);
      assert.equal(Buffer.from(parts[0], "base64url").length, 12);
      assert.equal(Buffer.from(parts[1], "base64url").length, 16);
      assert.match(parts[0], /^[A-Za-z0-9_-]+$/);
    });
  });

  it("detects a tampered ciphertext", () => {
    withKey(TEST_KEY, () => {
      const [iv, tag, cipher] = encryptToken("token").split(".");
      const flipped = Buffer.from(cipher, "base64url");

      flipped[0] ^= 0xff;

      assert.throws(
        () => decryptToken([iv, tag, flipped.toString("base64url")].join(".")),
        /unable to authenticate|bad decrypt|unsupported state/i,
      );
    });
  });

  it("detects a tampered tag", () => {
    withKey(TEST_KEY, () => {
      const [iv, tag, cipher] = encryptToken("token").split(".");
      const flipped = Buffer.from(tag, "base64url");

      flipped[0] ^= 0xff;

      assert.throws(() =>
        decryptToken([iv, flipped.toString("base64url"), cipher].join(".")),
      );
    });
  });

  it("rejects a malformed value", () => {
    withKey(TEST_KEY, () => {
      assert.throws(() => decryptToken("bare-en-del"), /unexpected format/i);
      assert.throws(
        () => decryptToken("kort.kort.kort"),
        /unexpected format/i,
      );
    });
  });

  it("fails loudly when the key is missing", () => {
    withKey(undefined, () => {
      assert.throws(
        () => getTokenEncryptionKey(),
        /TOKEN_ENCRYPTION_KEY is not set/,
      );
    });
  });

  it("rejects a key that is not 32 bytes", () => {
    withKey(Buffer.alloc(16, 1).toString("base64"), () => {
      assert.throws(
        () => getTokenEncryptionKey(),
        /must be 32 bytes/,
      );
    });
  });

  it("cannot decrypt with a different key", () => {
    const encrypted = withKey(TEST_KEY, () => encryptToken("token"));

    withKey(Buffer.alloc(32, 9).toString("base64"), () => {
      assert.throws(() => decryptToken(encrypted));
    });
  });
});
