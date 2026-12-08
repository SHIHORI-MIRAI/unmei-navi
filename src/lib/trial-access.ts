import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const TRIAL_COOKIE = "unmei-seminar-v1";
export const TRIAL_MS = 120 * 60 * 60 * 1000;

export function isTrialOnly() {
  return process.env.UNMEI_TRIAL_ONLY === "1";
}

export function normalizeCode(value: unknown) {
  if (typeof value !== "string" || value.length > 48) return null;
  const code = value.replace(/[\s-]/g, "").toLowerCase();
  return /^[a-f0-9]{20}$/.test(code) ? code : null;
}

export function hashCode(normalized: string) {
  return createHash("sha256").update(normalized).digest("hex");
}

function signingKey() {
  const key = process.env.UNMEI_TRIAL_SIGNING_KEY;
  return key && /^[a-fA-F0-9]{64}$/.test(key) ? Buffer.from(key, "hex") : null;
}

export function makeTrialCookie(expiresAt: number, now = Date.now()) {
  const key = signingKey();
  if (!key || !Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + TRIAL_MS + 5_000) return null;
  const payload = `v1.${expiresAt}`;
  return `${payload}.${createHmac("sha256", key).update(payload).digest("hex")}`;
}

export function readTrialExpiry(cookie?: string, now = Date.now()): number | null {
  const m = /^v1\.(\d{13})\.([a-f0-9]{64})$/.exec(cookie ?? "");
  if (!m) return null;
  const expiresAt = Number(m[1]);
  const expected = makeTrialCookie(expiresAt, now);
  if (!expected || !timingSafeEqual(Buffer.from(expected), Buffer.from(cookie!))) return null;
  return expiresAt;
}

export function trialSigningConfigured() {
  return Boolean(signingKey());
}
