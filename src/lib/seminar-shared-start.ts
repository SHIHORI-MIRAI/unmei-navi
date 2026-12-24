import { createHash, timingSafeEqual } from "node:crypto";

const END = Date.parse("2026-12-18T00:00:00+09:00");
const KEY_DIGEST = Buffer.from("201d3f32170070dd88a833280ac20ba45721f435deb5db2e97ae06ac637dabcc", "hex");
export const SHARED_TRIAL_RECEIPT = "unmei-seminar-shared-dec26";

export function sharedStartDecision(value: unknown, receipt: string | undefined, existingExpiry: number | null, now = Date.now()) {
  if (typeof value !== "string" || !/^[a-f0-9]{48}$/.test(value) ||
      !timingSafeEqual(KEY_DIGEST, createHash("sha256").update(value).digest())) return "invalid";
  if (existingExpiry !== null) return "resume";
  if (receipt !== undefined || now >= END) return "closed";
  return "start";
}

const DEC21_END = Date.parse("2026-12-23T00:00:00+09:00");
const DEC21_DIGEST = Buffer.from("b2921b5bc2087fb98b819ead15ceb77888dbfe7ec66e7cccfae2111573d2d9c7", "hex");
export const DEC21_RECEIPT = "unmei-seminar-shared-dec21-v1";

export function dec21SharedStartDecision(value: unknown, saved: string | undefined, expiry: number | null, now: number) {
  if (typeof value !== "string" || !/^[a-f0-9]{48}$/.test(value) ||
      !timingSafeEqual(DEC21_DIGEST, createHash("sha256").update(value).digest())) return "invalid";
  if (expiry !== null) return "resume";
  if (saved !== undefined || now >= DEC21_END) return "closed";
  return "start";
}

// A separate make-up window; earlier receipts and their expiry are unchanged.
const RETRY_END = Date.parse("2026-12-27T00:00:00+09:00");
const RETRY_DIGEST = Buffer.from("56682051173b85f431e8737a1f2b476dd5130091ad370bde7f02c494b9ba8a8f", "hex");
export const RETRY_RECEIPT = "unmei-seminar-retry-dec24-v1";

export function retrySharedStartDecision(value: unknown, saved: string | undefined, expiry: number | null, now: number) {
  if (typeof value !== "string" || !/^[a-f0-9]{48}$/.test(value) ||
      !timingSafeEqual(RETRY_DIGEST, createHash("sha256").update(value).digest())) return "invalid";
  if (expiry !== null) return "resume";
  if (saved !== undefined || now >= RETRY_END) return "closed";
  return "start";
}
