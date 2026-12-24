import { NextRequest, NextResponse } from "next/server";
import { hashCode, isTrialOnly, makeTrialCookie, normalizeCode, readTrialExpiry, TRIAL_MS, TRIAL_COOKIE, trialSigningConfigured } from "@/lib/trial-access";

import { SHARED_TRIAL_RECEIPT, sharedStartDecision, DEC21_RECEIPT, dec21SharedStartDecision, RETRY_RECEIPT, retrySharedStartDecision } from "@/lib/seminar-shared-start";

const headers = { "Cache-Control": "private, no-store" };

function fail(status: number, message: string) {
  return NextResponse.json({ ok: false, message }, { status, headers });
}

export async function POST(req: NextRequest) {
  if (!isTrialOnly()) return fail(404, "このページは現在、体験を受け付けていません。");
  const expectedOrigin = process.env.UNMEI_TRIAL_ORIGIN || `${req.nextUrl.protocol}//${req.headers.get("host")}`;
  if (req.headers.get("origin") !== expectedOrigin ||
      req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return fail(403, "体験ページを開き直してお試しください。");
  }
  const temporarilyUnavailable = () => fail(503, "ただいま体験を開始できません。少し時間をおいてお試しください。");
  let body: unknown;
  try { body = await req.json(); }
  catch { return fail(400, "体験ページを開き直してお試しください。"); }

  if (body && typeof body === "object" && "seminar" in body) {
    const dec21 = "event" in body && body.event === "1221";
    const retry = "event" in body && body.event === "1224-retry";
    const receiptName = retry ? RETRY_RECEIPT : dec21 ? DEC21_RECEIPT : SHARED_TRIAL_RECEIPT;
    const saved = req.cookies.get(receiptName)?.value;
    const now = Date.now();
    const existingExpiry = (dec21 || retry) ? readTrialExpiry(saved, now) :
      (readTrialExpiry(req.cookies.get(TRIAL_COOKIE)?.value, now) ?? readTrialExpiry(saved, now));
    const decision = (retry ? retrySharedStartDecision : dec21 ? dec21SharedStartDecision : sharedStartDecision)(body.seminar, saved, existingExpiry, now);
    if (decision === "invalid") return fail(401, "しほりINFOから届いた体験リンクを開き直してください。");
    if (decision === "closed") return fail(410, "新しく体験を始められる期間は終了しました。");
    const expiry = existingExpiry ?? now + TRIAL_MS;
    const cookie = makeTrialCookie(expiry, now);
    // Reopening another still-valid seminar link must not shorten the active trial.
    const activeExpiry = readTrialExpiry(req.cookies.get(TRIAL_COOKIE)?.value, now);
    const accessExpiry = Math.max(expiry, activeExpiry ?? 0);
    const accessCookie = makeTrialCookie(accessExpiry, now);
    if (!cookie || !accessCookie) return temporarilyUnavailable();
    const response = NextResponse.json({ ok: true }, { headers });
    const settings = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
    response.cookies.set(TRIAL_COOKIE, accessCookie, { ...settings, expires: new Date(accessExpiry) });
    if (!saved) response.cookies.set(receiptName, cookie, { ...settings, maxAge: 30 * 24 * 60 * 60 });
    return response;
  }

  const code = normalizeCode(body && typeof body === "object" && "code" in body ? body.code : null);
  if (!code) return fail(400, "招待コードを確認してください。");
  const base = process.env.UNMEI_TRIAL_DB_URL;
  const key = process.env.UNMEI_TRIAL_DB_SERVER_KEY;
  if (!base || !key || !trialSigningConfigured()) return temporarilyUnavailable();

  try {
    const endpoint = new URL("/rest/v1/rpc/unmei_claim_seminar_trial", base);
    if (endpoint.protocol !== "https:") return temporarilyUnavailable();
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: key,
        ...(key.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${key}` }),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_hash: hashCode(code) }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return temporarilyUnavailable();
    const record = await res.json();
    if (record?.status === "expired") return fail(410, "このコードの体験期間は終了しました。ご参加ありがとうございました。");
    if (record?.status === "closed") return fail(410, "このコードで体験を開始できる期間は終了しました。");
    if (record?.status === "invalid") return fail(401, "この招待コードは確認できませんでした。");
    if (record?.status !== "active") return temporarilyUnavailable();
    const expiry = record.expires_at_ms;
    const cookie = typeof expiry === "number" ? makeTrialCookie(expiry) : null;
    if (!cookie) return temporarilyUnavailable();
    const response = NextResponse.json({ ok: true }, { headers });
    response.cookies.set(TRIAL_COOKIE, cookie, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "lax", path: "/", expires: new Date(expiry),
    });
    return response;
  } catch {
    return temporarilyUnavailable();
  }
}
