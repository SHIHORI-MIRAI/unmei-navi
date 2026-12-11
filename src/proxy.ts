import { NextRequest, NextResponse } from "next/server";
import { isTrialOnly, readTrialExpiry, TRIAL_COOKIE } from "./lib/trial-access";

/**
 * 簡易パスワード保護。
 * - Vercel環境変数 APP_PASSWORD が未設定なら認証不要（既存ユーザー・ローカル開発の互換）
 * - 設定済みなら、未認証アクセスは /unlock にリダイレクト
 *
 * cookie は HttpOnly + Secure + SameSite=Lax で保存し、JS からの読み取りは不可。
 * 業務用途の簡易制限想定。本格的な認証は Supabase Auth 移行後に置き換える。
 */
const publicTrialPages = new Set(["/trial", "/terms", "/privacy", "/law"]);
const trialBillingPaths = new Set([
  "/premium", "/manual/pro", "/next-year/pro", "/unlock",
  "/api/unlock", "/api/pro-unlock", "/api/pro-manual", "/api/next-year-unlock",
]);

export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (isTrialOnly()) {
    if (publicTrialPages.has(path) || (path === "/api/trial/activate" || path === "/api/trial/line-invite") ||
        /^\/(cards|decorations|home|menu|nav|welcome)\/[a-z0-9_.-]+\.(png|jpe?g|webp|svg)$/i.test(path)) {
      return NextResponse.next();
    }
    const expiry = readTrialExpiry(req.cookies.get(TRIAL_COOKIE)?.value);
    if (!expiry || trialBillingPaths.has(path)) {
      const headers = { "Cache-Control": "private, no-store" };
      if (path.startsWith("/api/")) {
        return NextResponse.json({ ok: false, message: "体験の利用状況を確認してください。" }, { status: 403, headers });
      }
      const entry = req.nextUrl.clone();
      entry.pathname = "/trial";
      entry.search = expiry ? "" : "?entry=1";
      return NextResponse.redirect(entry, { headers });
    }
    const res = NextResponse.next();
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }

  // 通常の運命ナビは既存のパスワード方式を維持する。
  if (path === "/trial" || path.startsWith("/api/trial/")) return NextResponse.next();

  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();

  // 認証画面・APIエンドポイント・公開資産・規約類はスルー
  if (
    path === "/unlock" ||
    path === "/terms" ||
    path === "/privacy" ||
    path === "/law" ||
    // 有料版トリセツは一般向けの販売ページ。アプリのパスワードとは別に、
    // 購入cookie（unmei-pro）で自前に保護しているのでここは通す
    path === "/premium" ||
    path === "/manual/pro" ||
    path.startsWith("/api/pro-unlock") ||
    path.startsWith("/api/pro-manual") ||
    path.startsWith("/api/unlock") ||
    path.startsWith("/_next") ||
    path.startsWith("/favicon") ||
    path.endsWith(".png") ||
    path.endsWith(".jpg") ||
    path.endsWith(".svg") ||
    path.endsWith(".ico")
  ) {
    return NextResponse.next();
  }

  const cookie = req.cookies.get("unmei-unlock");
  if (cookie?.value === password) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/unlock";
  url.searchParams.set("from", path);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
