import assert from "node:assert/strict";
import { test } from "node:test";
import { hashCode, makeTrialCookie, normalizeCode, readTrialExpiry, TRIAL_MS } from "../src/lib/trial-access.ts";

test("codes pasted from an invitation normalize consistently", () => {
  const plain = "a1b2c3d4e5f60718293a";
  assert.equal(normalizeCode(" A1B2-C3D4-E5F6-0718-293A "), plain);
  assert.match(hashCode(plain), /^[a-f0-9]{64}$/);
  assert.equal(normalizeCode("A1B2"), null);
  assert.equal(normalizeCode({ code: plain }), null);
});

test("signed expiry is fixed at 120 hours and not valid at the deadline", () => {
  process.env.UNMEI_TRIAL_SIGNING_KEY = "cd".repeat(32); // Test fixture only.
  const now = 1_800_000_000_000;
  assert.equal(TRIAL_MS, 432_000_000);
  const expiry = now + TRIAL_MS;
  const token = makeTrialCookie(expiry, now);
  assert.ok(token);
  assert.equal(readTrialExpiry(token, expiry - 1), expiry);
  assert.equal(readTrialExpiry(token, expiry), null);
  assert.equal(readTrialExpiry(token, expiry + 1), null);
  assert.equal(readTrialExpiry(undefined, now), null);
  delete process.env.UNMEI_TRIAL_SIGNING_KEY;
  assert.equal(readTrialExpiry(token, now), null);
});
