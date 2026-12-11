import { createHash, timingSafeEqual } from "node:crypto";

const END = Date.parse("2026-12-17T00:00:00+09:00");
const KEY_DIGEST = Buffer.from("201d3f32170070dd88a833280ac20ba45721f435deb5db2e97ae06ac637dabcc", "hex");
export const SHARED_TRIAL_RECEIPT = "unmei-seminar-shared-dec26";

export function sharedStartDecision(value: unknown, receipt: string | undefined, existingExpiry: number | null, now = Date.now()) {
  if (typeof value !== "string" || !/^[a-f0-9]{48}$/.test(value) ||
      !timingSafeEqual(KEY_DIGEST, createHash("sha256").update(value).digest())) return "invalid";
  if (existingExpiry !== null) return "resume";
  if (receipt !== undefined || now >= END) return "closed";
  return "start";
}
