import { createHmac, timingSafeEqual } from "node:crypto";

export const LINE_USER_ID = /^U[0-9a-f]{32}$/;
export const CAMPAIGN_ID = /^[a-z0-9-]{3,60}$/;
export const SECRET_HEX = /^[a-f0-9]{64}$/;
export type InviteMode = "test" | "live";

export function suppliedSecretMatches(supplied: unknown, key: string) {
  return typeof supplied === "string" && SECRET_HEX.test(supplied) && SECRET_HEX.test(key) &&
    timingSafeEqual(Buffer.from(supplied, "hex"), Buffer.from(key, "hex"));
}

export function canInvite(mode: InviteMode, userId: string, testUserId?: string) {
  return LINE_USER_ID.test(userId) && (mode === "live" || (mode === "test" && userId === testUserId));
}

export function lineInviteCode(key: string, campaign: string, mode: InviteMode, userId: string) {
  return createHmac("sha256", Buffer.from(key, "hex"))
    .update(JSON.stringify(["unmei-line-invite-v1", campaign, mode, userId])).digest("hex").slice(0, 20);
}

export function lineTrialLink(origin: string, code: string) {
  const link = new URL("/trial", origin);
  link.hash = new URLSearchParams({ invite: code }).toString();
  return link.href;
}
