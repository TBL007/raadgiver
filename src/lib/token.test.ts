import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateManageToken, hashManageToken } from "./token";

describe("manage tokens", () => {
  it("creates a 32-byte base64url token", () => {
    const token = generateManageToken();

    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Buffer.from(token, "base64url").length, 32);
  });

  it("creates unique tokens", () => {
    const tokens = new Set(
      Array.from({ length: 100 }, () => generateManageToken()),
    );

    assert.equal(tokens.size, 100);
  });

  it("hashes tokens to a 64-character SHA-256 hex string", () => {
    const hash = hashManageToken("example-token");

    assert.match(hash, /^[a-f0-9]{64}$/);
  });

  it("hashes deterministically without exposing the token", () => {
    const token = generateManageToken();
    const first = hashManageToken(token);
    const second = hashManageToken(token);

    assert.equal(first, second);
    assert.notEqual(first, token);
  });
});
