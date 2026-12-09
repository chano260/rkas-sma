import test from "node:test";
import assert from "node:assert/strict";
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
} from "../src/lib/auth-core";
import { checkRateLimit, clearRateLimit, recordFailedAttempt } from "../src/lib/rate-limit";

test("password hashing and verification works", async () => {
  const hash = await hashPassword("rahasia123");
  assert.notEqual(hash, "rahasia123");
  assert.equal(await verifyPassword("rahasia123", hash), true);
  assert.equal(await verifyPassword("salah", hash), false);
});

test("signSessionToken and verifySessionToken round-trip and reject tamper/expiry", () => {
  const user = { id: 1, username: "operator", name: "Operator ARKAS", role: "OPERATOR" as const };
  const token = signSessionToken(user, 3600);
  const decoded = verifySessionToken(token);
  assert.deepEqual(decoded, user);

  // Tampered payload
  const parts = token.split(".");
  const tampered = `${parts[0]}x.${parts[1]}`;
  assert.equal(verifySessionToken(tampered), null);

  // Tampered signature
  const badSig = `${parts[0]}.${parts[1].slice(0, -2)}aa`;
  assert.equal(verifySessionToken(badSig), null);

  // Expired token
  const expired = signSessionToken(user, -10);
  assert.equal(verifySessionToken(expired), null);

  // Empty / undefined
  assert.equal(verifySessionToken(undefined), null);
});

test("rate limiter blocks after max failed attempts and resets on clear", () => {
  const key = "127.0.0.1:operator";
  clearRateLimit(key);
  for (let i = 0; i < 5; i++) {
    assert.equal(checkRateLimit(key, 5, 60_000, 1000).allowed, true);
    recordFailedAttempt(key, 60_000, 1000);
  }
  const blocked = checkRateLimit(key, 5, 60_000, 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 0);
  // Window expired
  assert.equal(checkRateLimit(key, 5, 60_000, 62_000).allowed, true);
  clearRateLimit(key);
});
