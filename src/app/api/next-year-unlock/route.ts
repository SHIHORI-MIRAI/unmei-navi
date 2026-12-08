import { isTrialOnly } from "@/lib/trial-access";
import { NextRequest, NextResponse } from "next/server";
import {
  PRO_COOKIE,
  verifyProToken,
  NEXT_YEAR_COOKIE,
  issueNextYearToken,
  verifyNextYearToken,
  validNextYearUnlockCodes,
  PRO_COOKIE_MAX_AGE,
  paypalConfigured,
  verifyPaypalOrder,
} from "@/lib/pro-access";
import { NEXT_YEAR_PRICE_JPY } from "@/lib/divination/pro-manual";

export const runtime = "nodejs";

interface Body {
  code?: string;
  paypalOrderId?: string;
}

/**
 * 単品「来年の取扱説明書」の解放状態を返す。
 * - PREMIUM（unmei-pro）購入者はバンドル特典として無料で読める（bundled=true）
 * - 単品購入者は unmei-ny で解放される
 */
export async function GET(req: NextRequest) {
  if (isTrialOnly()) {
    return NextResponse.json({ ok: false, message: "体験の利用状況を確認してください。" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const bundled = verifyProToken(req.cookies.get(PRO_COOKIE)?.value);
  const standalone = verifyNextYearToken(req.cookies.get(NEXT_YEAR_COOKIE)?.value);
  return NextResponse.json({
    unlocked: bundled || standalone,
    bundled, // PREMIUM購入によるもの
    paypal: paypalConfigured(),
    codeEnabled: validNextYearUnlockCodes().length > 0,
    price: NEXT_YEAR_PRICE_JPY,
  });
}

export async function POST(req: NextRequest) {
  if (isTrialOnly()) {
    return NextResponse.json({ ok: false, message: "体験の利用状況を確認してください。" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "リクエストが不正です" }, { status: 400 });
  }

  let source = "";

  if (body.paypalOrderId) {
    const result = await verifyPaypalOrder(body.paypalOrderId, NEXT_YEAR_PRICE_JPY);
    if (!result.ok) {
      return NextResponse.json({ ok: false, message: result.message }, { status: 200 });
    }
    source = "paypal";
  } else if (body.code) {
    const codes = validNextYearUnlockCodes();
    if (codes.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "コードでの解除はまだ有効化されていません（サーバーに NEXT_YEAR_UNLOCK_CODES が未設定です）。",
        },
        { status: 200 }
      );
    }
    const input = body.code.trim();
    if (!codes.some((c) => c === input)) {
      return NextResponse.json(
        { ok: false, message: "コードが違うようです。もう一度ご確認ください。" },
        { status: 200 }
      );
    }
    source = "code";
  } else {
    return NextResponse.json({ ok: false, message: "リクエストが不正です" }, { status: 400 });
  }

  const token = issueNextYearToken(source);
  if (!token) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "サーバー側の準備が未完了です（PRO_SECRET または ANTHROPIC_API_KEY が未設定です）。",
      },
      { status: 200 }
    );
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(NEXT_YEAR_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: PRO_COOKIE_MAX_AGE,
  });
  return res;
}
