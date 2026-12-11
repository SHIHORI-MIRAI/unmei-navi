import { NextRequest, NextResponse } from "next/server";
import { hashCode, isTrialOnly } from "@/lib/trial-access";
import { CAMPAIGN_ID, SECRET_HEX, canInvite, lineInviteCode, lineTrialLink, suppliedSecretMatches } from "@/lib/seminar-line-invites";

export const runtime = "nodejs";

function result(status: number) {
  return NextResponse.json({ ok: status === 200 }, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function readFields(req: NextRequest): Promise<Record<string, unknown> | null> {
  const type = req.headers.get("content-type")?.split(";")[0]?.trim();
  if (type !== "application/json" && type !== "application/x-www-form-urlencoded") return null;
  const reader = req.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0, raw = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2048) { await reader.cancel(); return null; }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    if (type === "application/x-www-form-urlencoded") {
      const params = new URLSearchParams(raw);
      if (params.getAll("secret").length !== 1 || params.getAll("line_user_id").length !== 1) return null;
      return { secret: params.get("secret"), line_user_id: params.get("line_user_id") };
    }
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch { return null; }
}

let cachedToken: { token: string; expiresAt: number; clientId: string } | undefined;

async function lineChannelToken() {
  const fixed = process.env.UNMEI_LINE_CHANNEL_ACCESS_TOKEN;
  if (fixed) return fixed;
  const id = process.env.UNMEI_LINE_CHANNEL_ID;
  const secret = process.env.UNMEI_LINE_CHANNEL_SECRET;
  if (!id || !/^\d{8,16}$/.test(id) || !secret || !/^[0-9a-f]{32}$/i.test(secret)) return null;
  if (cachedToken?.clientId === id && cachedToken.expiresAt > Date.now() + 30_000) return cachedToken.token;
  const response = await fetch("https://api.line.me/oauth2/v3/token", {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4000),
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: id, client_secret: secret }),
  });
  if (!response.ok) return null;
  const result = await response.json();
  if (typeof result?.access_token !== "string" || !result.access_token ||
      typeof result.expires_in !== "number" || result.expires_in <= 0) return null;
  cachedToken = { token: result.access_token, expiresAt: Date.now() + Math.min(result.expires_in, 900) * 1000, clientId: id };
  return cachedToken.token;
}

export async function POST(req: NextRequest) {
  const mode = process.env.UNMEI_LINE_INVITE_MODE;
  if (!isTrialOnly() || (mode !== "test" && mode !== "live")) return result(404);
  const secret = process.env.UNMEI_LINE_INVITE_WEBHOOK_SECRET;
  if (!secret || !SECRET_HEX.test(secret)) return result(503);
  const fields = await readFields(req);
  if (!fields || !suppliedSecretMatches(fields.secret, secret)) return result(403);
  const userId = fields.line_user_id;
  if (typeof userId !== "string" || !canInvite(mode, userId, process.env.UNMEI_LINE_TEST_USER_ID)) return result(403);

  const key = process.env.UNMEI_LINE_INVITE_KEY;
  const campaign = process.env.UNMEI_LINE_INVITE_CAMPAIGN;
  const cutoff = process.env.UNMEI_LINE_INVITE_REDEEM_BEFORE;
  const base = process.env.UNMEI_TRIAL_DB_URL;
  const dbKey = process.env.UNMEI_TRIAL_DB_SERVER_KEY;
  const originText = process.env.UNMEI_TRIAL_ORIGIN;
  if (!key || !SECRET_HEX.test(key) || key === secret || !campaign || !CAMPAIGN_ID.test(campaign) ||
      !cutoff || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(cutoff) ||
      !base || !dbKey || !originText) return result(503);
  const end = Date.parse(cutoff);
  if (!Number.isFinite(end)) return result(503);
  if (Date.now() >= end) return result(410);

  try {
    const origin = new URL(originText);
    const dbUrl = new URL("/rest/v1/rpc/unmei_register_seminar_line_invite", base);
    if (origin.protocol !== "https:" || origin.origin !== originText || origin.username || origin.password ||
        dbUrl.protocol !== "https:" || dbUrl.username || dbUrl.password) return result(503);
    const lineToken = await lineChannelToken();
    if (!lineToken) return result(503);
    const code = lineInviteCode(key, campaign, mode, userId);
    const db = await fetch(dbUrl, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4000),
      headers: { apikey: dbKey, ...(dbKey.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${dbKey}` }),
        "Content-Type": "application/json" },
      body: JSON.stringify({ p_hash: hashCode(code), p_redeem_before: new Date(end).toISOString() }),
    });
    if (!db.ok || (await db.json()) !== true) return result(503);
    const link = lineTrialLink(origin.origin, code);
    const line = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4000),
      headers: { Authorization: `Bearer ${lineToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ to: userId, messages: [{ type: "text", text:
        `ご参加ありがとうございます。運命ナビの5日間体験はこちらです。\n${link}\n\n「5日間の無料体験を始める」を押すと、そこから5日間使えます。このリンクはご本人用です。` }] }),
    });
    return result(line.ok ? 200 : 502);
  } catch { return result(503); }
}
