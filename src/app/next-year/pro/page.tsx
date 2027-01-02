"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadProfile, loadHouseSystem } from "@/lib/storage";
import {
  buildYearlyManual,
  type YearlyManualResult,
  PRO_PRICE_LABEL,
  NEXT_YEAR_PRICE_LABEL,
} from "@/lib/divination";

interface UnlockStatus {
  unlocked: boolean;
  bundled: boolean; // PREMIUM購入による解放か
  paypal: boolean;
  codeEnabled: boolean;
}

type PaypalButtons = (config: unknown) => { render: (sel: string) => void };
declare global {
  interface Window {
    paypal?: { Buttons: PaypalButtons };
  }
}

type Profile = {
  birthDate: string;
  birthTime?: string;
  birthPlace?: string;
  birthLat?: number;
  birthLng?: number;
  name?: string;
};

function energyColor(v: number): string {
  return v >= 75 ? "#f97316" : v >= 50 ? "#eab308" : "#a0917b";
}

const THEME_COLOR: Record<string, string> = {
  work: "#0ea5e9",
  money: "#f59e0b",
  relationship: "#ec4899",
  health: "#10b981",
};

const TAG_STYLE: Record<string, string> = {
  勝負: "bg-accent-orange/15 text-accent-orange",
  整え: "bg-violet-100 text-violet-600",
  通常: "bg-background text-muted",
};

export default function NextYearProPage() {
  const router = useRouter();
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const [status, setStatus] = useState<UnlockStatus | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [houseSystem, setHouseSystem] = useState<"placidus" | "wholesign">("placidus");
  const [targetYear, setTargetYear] = useState<number>(currentYear);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");

  useEffect(() => {
    const p = loadProfile();
    if (p) {
      setProfile({
        birthDate: p.birthDate,
        birthTime: p.birthTime,
        birthPlace: p.birthPlace,
        birthLat: p.birthLat,
        birthLng: p.birthLng,
        name: p.name,
      });
      setHouseSystem(loadHouseSystem());
    }
    fetch("/api/next-year-unlock")
      .then((r) => r.json())
      .then((d) =>
        setStatus({
          unlocked: d.unlocked,
          bundled: d.bundled,
          paypal: d.paypal,
          codeEnabled: d.codeEnabled,
        })
      )
      .catch(() =>
        setStatus({ unlocked: false, bundled: false, paypal: false, codeEnabled: false })
      );
  }, []);

  const submitCode = useCallback(async () => {
    setCodeError("");
    try {
      const res = await fetch("/api/next-year-unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (data.ok) {
        setStatus((prev) => (prev ? { ...prev, unlocked: true } : prev));
        setCode("");
      } else {
        setCodeError(data.message || "解除できませんでした");
      }
    } catch {
      setCodeError("通信に失敗しました。もう一度お試しください。");
    }
  }, [code]);

  const onPaypalApproved = useCallback(async (orderId: string) => {
    try {
      const res = await fetch("/api/next-year-unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paypalOrderId: orderId }),
      });
      const data = await res.json();
      if (data.ok) {
        setStatus((prev) => (prev ? { ...prev, unlocked: true } : prev));
      } else {
        setCodeError(data.message || "お支払いの確認ができませんでした");
      }
    } catch {
      setCodeError("通信に失敗しました。もう一度お試しください。");
    }
  }, []);

  const manual: YearlyManualResult | null = useMemo(() => {
    if (!status?.unlocked || !profile?.birthDate) return null;
    try {
      return buildYearlyManual(profile, targetYear, houseSystem);
    } catch {
      return null;
    }
  }, [status?.unlocked, profile, targetYear, houseSystem]);

  if (!status) {
    return <p className="text-center text-sm text-muted py-16">…</p>;
  }

  // --- 未購入：案内＋コード解除 ---
  if (!status.unlocked) {
    return (
      <SalesView
        status={status}
        code={code}
        setCode={setCode}
        codeError={codeError}
        submitCode={submitCode}
        onPaypalApproved={onPaypalApproved}
      />
    );
  }

  // --- 購入済み：プロフィール未登録 ---
  if (!profile?.birthDate) {
    return (
      <div className="space-y-4 text-center py-10">
        <p className="text-sm text-muted">
          自己分析には生年月日が必要です。プロフィールを登録してください。
        </p>
        <button
          onClick={() => router.push("/profile")}
          className="inline-block bg-accent-orange text-white px-6 py-2.5 rounded-full text-sm font-medium"
        >
          プロフィールを登録する
        </button>
      </div>
    );
  }

  if (!manual) {
    return <p className="text-center text-sm text-muted py-16">…</p>;
  }

  const isNext = targetYear === currentYear + 1;

  // --- 購入済み：本文 ---
  return (
    <div className="space-y-4">
      {/* 表紙 */}
      <section className="pro-chapter bg-gradient-to-br from-accent-gold/15 via-card-bg to-accent-orange/10 border border-accent-gold/40 rounded-2xl p-6 shadow-sm text-center space-y-2">
        <span className="inline-block text-[10px] tracking-[0.2em] font-bold text-accent-gold border border-accent-gold/50 rounded-full px-3 py-1">
          PREMIUM
        </span>
        <h2 className="text-2xl font-bold text-accent-orange font-mincho leading-snug">
          {manual.name !== "あなた" ? `${manual.name}さんの` : ""}
          {targetYear}年の取扱説明書
        </h2>
        <div className="text-3xl pt-1">{manual.seasonIcon}</div>
        <p className="text-base text-foreground font-mincho">{manual.seasonName}</p>
        {/* ① 今年をひとことで（テーマワード） */}
        <div className="pt-2">
          <p className="text-[10px] tracking-[0.3em] text-accent-gold">今年をひとことで</p>
          <p className="text-[34px] leading-tight font-bold text-accent-orange font-mincho">
            「{manual.themeWord}」
          </p>
          <p className="text-[11.5px] text-foreground/75">{manual.themeWordSub}</p>
        </div>
        {manual.isTenchuYear && (
          <span className="inline-block text-[11px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
            算命学：整える年
          </span>
        )}
        <div className="pt-1">
          <span className="text-2xl font-bold text-accent-orange">
            {manual.energy}
            <span className="text-xs text-muted ml-0.5">/100</span>
          </span>
          <p className="text-[10px] text-muted">{targetYear}年の総合エネルギー</p>
        </div>
      </section>

      {/* 操作行（印刷・年切替） */}
      <div className="flex items-center justify-between gap-2 no-print">
        <div className="flex gap-1.5">
          <button
            onClick={() => setTargetYear(currentYear)}
            className={`px-3 py-1.5 rounded-full text-xs border ${
              targetYear === currentYear
                ? "bg-accent-orange text-white border-accent-orange"
                : "bg-card-bg border-card-border text-muted"
            }`}
          >
            今年 {currentYear}
          </button>
          <button
            onClick={() => setTargetYear(currentYear + 1)}
            className={`px-3 py-1.5 rounded-full text-xs border ${
              isNext
                ? "bg-accent-orange text-white border-accent-orange"
                : "bg-card-bg border-card-border text-muted"
            }`}
          >
            来年 {currentYear + 1}
          </button>
        </div>
        <button
          onClick={() => window.print()}
          className="text-xs bg-white border border-card-border rounded-full px-3 py-1.5 text-muted hover:border-accent-gold transition-colors"
        >
          🖨 印刷 / PDF保存
        </button>
      </div>

      {/* 全体像 */}
      <Section icon="❖" title={`${targetYear}年の全体像`}>
        {manual.overview.map((p, i) => (
          <p key={i} className="text-[13px] text-foreground/90 leading-[1.9]">
            {p}
          </p>
        ))}
      </Section>

      {/* ③ ラッキー早見表 */}
      <section className="pro-chapter bg-gradient-to-br from-accent-gold/10 via-card-bg to-accent-orange/5 border border-accent-gold/30 rounded-2xl p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-accent-gold flex items-center gap-1.5">
          <span>🍀</span> {targetYear}年のラッキー早見表
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-white/70 rounded-xl px-3 py-2.5 flex items-center gap-2.5">
            <span
              className="w-7 h-7 rounded-full flex-shrink-0 border border-black/5 shadow-inner"
              style={{ backgroundColor: manual.yearLucky.color.hex }}
            />
            <div>
              <p className="text-[10px] text-muted">ラッキーカラー</p>
              <p className="text-sm font-bold text-foreground">{manual.yearLucky.color.name}</p>
            </div>
          </div>
          <div className="bg-white/70 rounded-xl px-3 py-2.5">
            <p className="text-[10px] text-muted">ラッキーナンバー</p>
            <p className="text-xl font-bold text-accent-orange leading-tight">
              {manual.yearLucky.number}
            </p>
          </div>
          <div className="bg-white/70 rounded-xl px-3 py-2.5">
            <p className="text-[10px] text-muted">吉方位</p>
            <p className="text-sm font-bold text-foreground">
              {manual.yearLucky.directions.length > 0
                ? manual.yearLucky.directions.join("・")
                : "—"}
            </p>
          </div>
          <div className="bg-white/70 rounded-xl px-3 py-2.5">
            <p className="text-[10px] text-muted">開運キーワード</p>
            <p className="text-sm font-bold text-foreground">{manual.yearLucky.keyword}</p>
          </div>
        </div>
        <p className="text-[12px] text-foreground/85 leading-relaxed bg-white/60 rounded-xl px-3 py-2.5">
          <span className="text-accent-gold font-bold">開運アクション▸</span>{" "}
          {manual.yearLucky.action}
        </p>
      </section>

      {/* 根拠（命式・配置） */}
      <section className="pro-chapter bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2">
        <h3 className="text-sm font-bold text-accent-gold flex items-center gap-1.5">
          <span>⌘</span> あなたの{targetYear}年の命式・配置
        </h3>
        <div className="space-y-1.5">
          {manual.evidence.map((e, i) => (
            <div key={i} className="flex gap-2 text-[12px]">
              <span className="w-24 flex-shrink-0 text-muted">{e.label}</span>
              <span className="text-foreground/90">{e.value}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 12ヶ月の過ごし方 */}
      <section className="pro-chapter bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-accent-gold flex items-center gap-1.5">
          <span>📅</span> 12ヶ月の過ごし方
        </h3>
        <div className="space-y-2.5">
          {manual.months.map((m) => (
            <div
              key={m.month}
              className="border border-card-border rounded-xl p-3 space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-foreground w-10">
                  {m.month}月
                </span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    TAG_STYLE[m.tag] ?? TAG_STYLE.通常
                  }`}
                >
                  {m.tag}
                </span>
                <span className="text-[12px] text-foreground/80 flex-1">
                  {m.theme}
                </span>
                <span
                  className="text-[11px] font-bold tabular-nums"
                  style={{ color: energyColor(m.energy) }}
                >
                  {m.energy}
                </span>
              </div>
              <div className="w-full bg-background rounded-full h-1">
                <div
                  className="h-1 rounded-full"
                  style={{ width: `${m.energy}%`, backgroundColor: energyColor(m.energy) }}
                />
              </div>
              <p className="text-[12px] text-foreground/85 leading-relaxed">{m.spend}</p>
              <p className="text-[11px] text-muted leading-relaxed">
                <span className="text-accent-gold">注意▸</span> {m.caution}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ② 開運日カレンダー */}
      <section className="pro-chapter bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-accent-gold flex items-center gap-1.5">
          <span>🗓</span> {targetYear}年の開運日カレンダー
        </h3>
        <p className="text-[11px] text-muted leading-relaxed">
          その年の共通の吉日です。手帳やカレンダーに書き写して、スタートや願いごとの目印に。（新月・満月は±1日ほどの目安）
        </p>

        <div className="space-y-1.5">
          <p className="text-[12px] font-bold text-accent-orange">
            🎊 天赦日（年に数回の最強開運日）
          </p>
          <div className="flex flex-wrap gap-1.5">
            {manual.auspicious.tensha.map((d, i) => (
              <span
                key={i}
                className="text-[12px] bg-accent-orange/10 text-accent-orange rounded-full px-2.5 py-1 font-medium"
              >
                {d.month}/{d.day}（{d.weekday}）{d.alsoIchiryu ? " ✨" : ""}
              </span>
            ))}
          </div>
          {manual.auspicious.tensha.some((d) => d.alsoIchiryu) && (
            <p className="text-[10.5px] text-muted">✨＝一粒万倍日と重なる、特に強い日</p>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="text-[12px] font-bold text-indigo-500">
            🌑 新月（願い・スタートに）
          </p>
          <div className="flex flex-wrap gap-1.5">
            {manual.auspicious.newMoons.map((d, i) => (
              <span
                key={i}
                className="text-[12px] bg-indigo-50 text-indigo-600 rounded-full px-2.5 py-1"
              >
                {d.month}/{d.day}（{d.weekday}）
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[12px] font-bold text-amber-500">
            🌕 満月（感謝・手放しに）
          </p>
          <div className="flex flex-wrap gap-1.5">
            {manual.auspicious.fullMoons.map((d, i) => (
              <span
                key={i}
                className="text-[12px] bg-amber-50 text-amber-600 rounded-full px-2.5 py-1"
              >
                {d.month}/{d.day}（{d.weekday}）
              </span>
            ))}
          </div>
        </div>

        <p className="text-[11.5px] text-foreground/85 leading-relaxed bg-background rounded-xl px-3 py-2.5">
          あなたの勝負月は{" "}
          <span className="font-bold text-accent-orange">{manual.peakMonth}月</span>
          。この月に重なる開運日は、大事なスタートに特におすすめのタイミングです。
        </p>
      </section>

      {/* テーマ別の深掘り */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-accent-gold flex items-center gap-1.5">
          <span>◈</span> テーマ別・{targetYear}年の読み解き
        </h3>
        {manual.themes.map((th) => {
          const color = THEME_COLOR[th.key] ?? "#f59e0b";
          return (
            <article
              key={th.key}
              className="pro-chapter bg-card-bg border border-card-border rounded-2xl shadow-sm overflow-hidden"
            >
              <div
                className="px-4 py-2.5 flex items-center gap-2"
                style={{ backgroundColor: `${color}12`, borderBottom: `1px solid ${color}30` }}
              >
                <span className="text-lg">{th.icon}</span>
                <p className="text-sm font-bold text-foreground">{th.title}</p>
              </div>
              <div className="p-4 space-y-2.5">
                {th.paragraphs.map((p, i) => (
                  <p key={i} className="text-[13px] text-foreground/90 leading-[1.9]">
                    {p}
                  </p>
                ))}
                <p className="text-[10.5px] text-muted/80 leading-relaxed pt-1 border-t border-card-border">
                  {th.evidence}
                </p>
              </div>
            </article>
          );
        })}
      </section>

      {/* 行動プラン */}
      <section className="pro-chapter bg-gradient-to-br from-accent-orange/5 to-card-bg border border-accent-orange/20 rounded-2xl p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-accent-orange flex items-center gap-1.5">
          <span>✓</span> {targetYear}年の行動プラン
        </h3>
        <div className="grid grid-cols-1 gap-2">
          {manual.actionPlan.map((a, i) => (
            <div key={i} className="flex gap-2.5 bg-background rounded-xl px-3 py-2.5">
              <span className="text-xl flex-shrink-0">{a.icon}</span>
              <div>
                <p className="text-[13px] font-bold text-foreground">{a.title}</p>
                <p className="text-[12px] text-foreground/80 leading-relaxed mt-0.5">
                  {a.body}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 結び */}
      <section className="pro-chapter bg-card-bg border border-accent-gold/30 rounded-2xl p-5 shadow-sm space-y-2">
        <div className="flex items-center gap-2 text-accent-gold text-sm">
          <span>✦</span>
          <span>{targetYear}年のあなたへ</span>
        </div>
        {manual.closing.map((p, i) => (
          <p key={i} className="text-[13px] text-foreground/90 leading-[1.9]">
            {p}
          </p>
        ))}
      </section>

      <p className="text-center text-xs text-muted/60 px-4 no-print">
        ※ 本サービスの結果は自己理解のための参考情報です。人生の重要な判断はご自身の責任で行ってください。
      </p>

      <div className="no-print text-center space-x-3 text-[11px]">
        <Link href="/next-year" className="underline text-accent-gold">
          無料版の「来年のあなたの運勢」へ
        </Link>
        <Link href="/premium" className="underline text-accent-gold">
          有料版メニュー
        </Link>
      </div>
    </div>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="pro-chapter bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2.5">
      <h3 className="text-sm font-bold text-accent-orange flex items-center gap-1.5">
        <span>{icon}</span> {title}
      </h3>
      {children}
    </section>
  );
}

// --- 未購入：案内画面 ---

function SalesView({
  status,
  code,
  setCode,
  codeError,
  submitCode,
  onPaypalApproved,
}: {
  status: UnlockStatus;
  code: string;
  setCode: (v: string) => void;
  codeError: string;
  submitCode: () => void;
  onPaypalApproved: (orderId: string) => void;
}) {
  const thisYear = new Date().getFullYear();
  return (
    <div className="space-y-5">
      <section className="bg-gradient-to-br from-accent-gold/15 via-card-bg to-accent-orange/10 border border-accent-gold/40 rounded-2xl p-5 shadow-sm text-center space-y-2.5">
        <span className="inline-block text-[10px] tracking-[0.2em] font-bold text-accent-gold border border-accent-gold/50 rounded-full px-3 py-1">
          PREMIUM
        </span>
        <h2 className="text-2xl font-bold text-accent-orange font-mincho leading-snug">
          {thisYear}年の取扱説明書
        </h2>
        <p className="text-[13px] text-foreground/85 leading-relaxed px-1">
          {thisYear}年のあなたを、6占術すべてで一冊に。
          <strong className="text-accent-orange">12ヶ月それぞれの過ごし方</strong>、
          <strong className="text-accent-orange">仕事・お金・人間関係・健康のテーマ別深掘り</strong>、
          そして
          <strong className="text-accent-orange">今年のラッキー早見表・開運日カレンダー</strong>
          まで。印刷して手帳代わりに、一年の指針として手元に置けます。
        </p>
        <p className="text-3xl font-bold text-foreground pt-1">{NEXT_YEAR_PRICE_LABEL.ja}</p>
        <p className="text-[11px] text-muted">単品・買い切り</p>
      </section>

      {/* 中身 */}
      <section className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2">
        <h3 className="text-sm font-bold text-foreground">📖 この取扱説明書に書かれていること</h3>
        <ul className="space-y-1.5">
          {[
            `${thisYear}年をひとことで表すテーマワードと全体像（6占術の統合）`,
            "今年のラッキー早見表（カラー・ナンバー・吉方位・開運キーワード）",
            `${thisYear}年の開運日カレンダー（天赦日・新月・満月）`,
            "12ヶ月それぞれの過ごし方・注意点・勝負月/充電月",
            "テーマ別の深掘り：仕事・キャリア／お金／人間関係／健康",
            "あなたの命式・配置の根拠つき／印刷・PDF保存対応",
          ].map((t, i) => (
            <li key={i} className="flex items-start gap-2 text-[12.5px] text-foreground/85">
              <span className="text-accent-gold mt-0.5">◆</span>
              <span className="leading-relaxed">{t}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 申し込み（単品購入） */}
      <section className="bg-gradient-to-br from-accent-orange/10 via-card-bg to-accent-gold/5 border border-accent-orange/30 rounded-2xl p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-foreground text-center">お申し込み</h3>
        <p className="text-center text-2xl font-bold text-accent-orange">
          {NEXT_YEAR_PRICE_LABEL.ja}
        </p>

        {status.paypal ? (
          <div className="space-y-1.5">
            <PaypalButton onApproved={onPaypalApproved} />
            <p className="text-[11px] text-muted leading-relaxed">
              PayPalアカウントをお持ちでない方も、そのままクレジットカード／デビットカードでお支払いいただけます。ご購入後、このページで読めるようになります。
            </p>
          </div>
        ) : (
          !status.codeEnabled && (
            <p className="text-[12px] text-foreground/80 bg-white/70 rounded-xl px-3 py-2.5 leading-relaxed">
              ただいまお申し込み方法を準備中です。LINEからお問い合わせください。
            </p>
          )
        )}

        {/* コード解除 */}
        {status.codeEnabled && (
          <div className="pt-2 border-t border-card-border space-y-1.5">
            <p className="text-[12px] font-medium text-foreground">
              アンロックコードをお持ちの方
            </p>
            <div className="flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="コードを入力"
                className="flex-1 min-w-0 bg-white border border-card-border rounded-lg px-3 py-2 text-sm"
              />
              <button
                onClick={submitCode}
                disabled={!code.trim()}
                className="flex-shrink-0 bg-accent-orange text-white text-sm font-medium rounded-lg px-4 py-2 disabled:opacity-40"
              >
                解除する
              </button>
            </div>
          </div>
        )}

        {codeError && <p className="text-[12px] text-danger">{codeError}</p>}
      </section>

      {/* バンドル案内（PREMIUM購入者は無料） */}
      <section className="bg-card-bg border border-accent-gold/30 rounded-2xl p-4 shadow-sm space-y-2.5 text-center">
        <p className="text-[12.5px] text-foreground/85 leading-relaxed">
          ＜お得＞この「{thisYear}年の取扱説明書」は、
          <strong className="text-accent-orange">「わたしの取扱説明書 PREMIUM」（{PRO_PRICE_LABEL.ja}・全20ページ）</strong>
          をご購入の方なら、<strong>追加料金なし</strong>で読めます。両方気になる方は PREMIUM がお得です。
        </p>
        <Link
          href="/manual/pro"
          className="inline-block text-[12px] text-accent-gold underline"
        >
          PREMIUM（わたしの取扱説明書）を見る →
        </Link>
      </section>

      <p className="text-center text-[11px]">
        <Link href="/next-year" className="underline text-accent-gold">
          無料版の「来年のあなたの運勢」を見る
        </Link>
      </p>

      <p className="text-center text-[11px] text-muted/80 px-4 leading-relaxed">
        ※ 本サービスの結果は自己理解のための参考情報です。人生の重要な判断はご自身の責任で行ってください。
      </p>
    </div>
  );
}

/** PayPalスマートボタン（単品 来年の取扱説明書）。SDKはこの画面を開いたときだけ読み込む */
function PaypalButton({ onApproved }: { onApproved: (orderId: string) => void }) {
  const containerId = "ny-paypal-button-container";
  const rendered = useRef(false);
  const approvedRef = useRef(onApproved);
  useEffect(() => {
    approvedRef.current = onApproved;
  }, [onApproved]);

  useEffect(() => {
    const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;
    if (!clientId || rendered.current) return;

    const render = () => {
      if (rendered.current || !window.paypal) return;
      rendered.current = true;
      window.paypal
        .Buttons({
          style: { layout: "vertical", shape: "pill", label: "pay" },
          createOrder: (
            _data: unknown,
            actions: { order: { create: (o: unknown) => Promise<string> } }
          ) =>
            actions.order.create({
              // JPY は小数を持たないため整数の文字列で渡す（980円）
              purchase_units: [{ amount: { value: "980", currency_code: "JPY" } }],
            }),
          onApprove: async (
            data: { orderID: string },
            actions: { order: { capture: () => Promise<unknown> } }
          ) => {
            await actions.order.capture();
            approvedRef.current(data.orderID);
          },
        })
        .render(`#${containerId}`);
    };

    if (window.paypal) {
      render();
      return;
    }

    const script = document.createElement("script");
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(
      clientId
    )}&currency=JPY&intent=capture`;
    script.async = true;
    script.onload = render;
    document.body.appendChild(script);
  }, []);

  return <div id={containerId} />;
}
