import { NextRequest, NextResponse } from "next/server";
import { hashCode, isTrialOnly, makeTrialCookie, normalizeCode, TRIAL_COOKIE, trialSigningConfigured } from "@/lib/trial-access";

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
  const base = process.env.UNMEI_TRIAL_DB_URL;
  const key = process.env.UNMEI_TRIAL_DB_SERVER_KEY;
  const temporarilyUnavailable = () => fail(503, "ただいま体験を開始できません。少し時間をおいてお試しください。");
  if (!base || !key || !trialSigningConfigured()) return temporarilyUnavailable();

  let code: string | null;
  try {
    const body: unknown = JSON.parse(await req.text());
    code = normalizeCode(body && typeof body === "object" && "code" in body ? body.code : null);
  } catch {
    return fail(400, "招待コードを確認してください。");
  }
  if (!code) return fail(400, "招待コードを確認してください。");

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
