"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadProfile, loadHouseSystem } from "@/lib/storage";
import {
  buildYearlyManual,
  type YearlyManualResult,
  type YearlyManualMonth,
  type YearlyManualTheme,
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

// 月の運気色（棒グラフ・数値）
function barColor(tag: YearlyManualMonth["tag"]): string {
  return tag === "勝負" ? "#c0502e" : tag === "整え" ? "#7c5ccb" : "#2f6b5c";
}

const THEME_SUB: Record<string, string> = {
  work: "働き方と成果",
  money: "入る・使う・貯める",
  relationship: "出会いと縁",
  health: "心と体のメンテ",
};

const QUARTERS: { icon: string; label: string; name: string; months: number[] }[] = [
  { icon: "🌱", label: "1〜3月", name: "芽吹きの準備", months: [1, 2, 3] },
  { icon: "🌸", label: "4〜6月", name: "動き出す", months: [4, 5, 6] },
  { icon: "☀️", label: "7〜9月", name: "実らせる", months: [7, 8, 9] },
  { icon: "🍁", label: "10〜12月", name: "まとめて次へ", months: [10, 11, 12] },
];

// 五行レーダーの配色
const EL_META: { k: "木" | "火" | "土" | "金" | "水"; color: string }[] = [
  { k: "木", color: "#4a9d5b" },
  { k: "火", color: "#d9534f" },
  { k: "土", color: "#c9a227" },
  { k: "金", color: "#9a8f7c" },
  { k: "水", color: "#3a78c2" },
];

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

  // --- 購入済み：本文（グリーンのエディトリアル・ドキュメント） ---
  return (
    <div className="ny-doc space-y-5">
      <style>{NY_STYLE}</style>

      {/* 操作行（印刷・年切替）※印刷には出さない */}
      <div className="flex items-center justify-between gap-2 no-print">
        <div className="flex gap-1.5">
          <button
            onClick={() => setTargetYear(currentYear)}
            className={`px-3 py-1.5 rounded-full text-xs border ${
              targetYear === currentYear
                ? "bg-[#1f3d33] text-white border-[#1f3d33]"
                : "bg-white border-card-border text-muted"
            }`}
          >
            今年 {currentYear}
          </button>
          <button
            onClick={() => setTargetYear(currentYear + 1)}
            className={`px-3 py-1.5 rounded-full text-xs border ${
              isNext
                ? "bg-[#1f3d33] text-white border-[#1f3d33]"
                : "bg-white border-card-border text-muted"
            }`}
          >
            来年 {currentYear + 1}
          </button>
        </div>
        <button
          onClick={() => window.print()}
          className="text-xs bg-white border border-card-border rounded-full px-3 py-1.5 text-[#1f3d33] hover:border-[#c4942a] transition-colors"
        >
          🖨 PDFで保存 / 印刷
        </button>
      </div>

      {/* ===== 表紙（グリーンのヒーロー） ===== */}
      <section className="ny-hero pro-chapter">
        <div className="ny-hero-top">
          <span className="ny-kicker-gold">運命ナビ ／ {targetYear}</span>
          {manual.isTenchuYear && <span className="ny-hero-badge">整える年</span>}
        </div>
        <div className="ny-hero-main">
          <div className="ny-hero-text">
            <h1 className="ny-hero-title font-mincho">
              {manual.name !== "あなた" ? `${manual.name}さんの` : ""}
              <br />
              {targetYear}年の取扱説明書
            </h1>
            <p className="ny-hero-energy-label">
              年間総合エネルギー <b>{manual.energy}</b> / 100
            </p>
          </div>
          <Donut value={manual.energy} />
        </div>
        <div className="ny-hero-theme">
          <p className="ny-hero-season font-mincho">
            {manual.seasonIcon} {manual.seasonName}。
          </p>
          <p className="ny-hero-word font-mincho">「{manual.themeWord}」</p>
          <p className="ny-hero-sub">{manual.themeWordSub}</p>
          <p className="ny-hero-nudge">▸ {manual.yearLucky.action}</p>
        </div>
      </section>

      {/* クイックナビ（印刷には出さない） */}
      <nav className="ny-nav no-print">
        {[
          ["#ny-guide", "トリセツ"],
          ["#ny-rhythm", "年間グラフ"],
          ["#ny-quarter", "四半期"],
          ["#ny-calendar", "開運日"],
          ["#ny-life", "テーマ別"],
          ["#ny-profile", "早見表"],
          ["#ny-action", "行動"],
        ].map(([href, label]) => (
          <a key={href} href={href} className="ny-nav-item">
            {label}
          </a>
        ))}
      </nav>

      {/* ===== 全体像 ===== */}
      <SectionCard id="ny-overview" no="00" kicker="OVERVIEW" title={`${targetYear}年の全体像`}>
        {manual.overview.map((p, i) => (
          <p key={i} className="ny-p">
            {p}
          </p>
        ))}
      </SectionCard>

      {/* ===== あなたのトリセツ ===== */}
      <SectionCard id="ny-guide" no="01" kicker="OWNER'S GUIDE" title="あなたのトリセツ">
        <p className="ny-lead font-mincho">{manual.toriSetsu.catchphrase}</p>

        <ToriBlock label="特長" icon="✦">
          <ul className="ny-ul">
            {manual.toriSetsu.strengths.map((s, i) => (
              <li key={i}>
                <span className="ny-src">{s.source}</span>
                {s.text}
              </li>
            ))}
          </ul>
        </ToriBlock>

        <ToriBlock label="正しい使い方" icon="🔆">
          <ul className="ny-ul">
            {manual.toriSetsu.usage.map((u, i) => (
              <li key={i}>{u}</li>
            ))}
          </ul>
        </ToriBlock>

        <ToriBlock label="お手入れ（元気の回復法）" icon="🫧">
          <div className="ny-charge">
            <div className="ny-charge-tile">
              <span
                className="ny-swatch"
                style={{ backgroundColor: manual.toriSetsu.charge.colorHex }}
              />
              <div>
                <p className="ny-charge-k">色</p>
                <p className="ny-charge-v">{manual.toriSetsu.charge.color}</p>
              </div>
            </div>
            <div className="ny-charge-tile">
              <div>
                <p className="ny-charge-k">数</p>
                <p className="ny-charge-v ny-charge-num">{manual.toriSetsu.charge.number}</p>
              </div>
            </div>
            <div className="ny-charge-tile">
              <div>
                <p className="ny-charge-k">方位</p>
                <p className="ny-charge-v">
                  {manual.toriSetsu.charge.directions.length
                    ? manual.toriSetsu.charge.directions.join("・")
                    : "—"}
                </p>
              </div>
            </div>
            <div className="ny-charge-tile">
              <div>
                <p className="ny-charge-k">五行</p>
                <p className="ny-charge-v">{manual.toriSetsu.charge.favorableElement}</p>
              </div>
            </div>
          </div>
        </ToriBlock>

        {manual.toriSetsu.avoid.length > 0 && (
          <ToriBlock label="ご注意" icon="⚠️">
            <ul className="ny-ul">
              {manual.toriSetsu.avoid.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </ToriBlock>
        )}

        {manual.toriSetsu.troubleshooting.length > 0 && (
          <ToriBlock label="故障かな？と思ったら" icon="🔧">
            <div className="ny-trouble">
              {manual.toriSetsu.troubleshooting.map((t, i) => (
                <div key={i} className="ny-trouble-row">
                  <p className="ny-trouble-sym">{t.symptom}</p>
                  <p className="ny-trouble-act">→ {t.action}</p>
                </div>
              ))}
            </div>
          </ToriBlock>
        )}

        <div className="ny-forothers">
          <p className="ny-forothers-label">周りの人へ</p>
          <p className="ny-forothers-text font-mincho">{manual.toriSetsu.forOthers}</p>
        </div>
      </SectionCard>

      {/* ===== 年間グラフ ===== */}
      <SectionCard
        id="ny-rhythm"
        no="02"
        kicker="YEARLY RHYTHM"
        title={`${manual.bottomMonth}月に整えて、${manual.peakMonth}月に動く`}
      >
        <p className="ny-note">月別エネルギー（100点満点）</p>
        <MonthChart key={targetYear} months={manual.months} peakMonth={manual.peakMonth} />
        {/* 印刷用：12ヶ月の過ごし方をすべて展開 */}
        <div className="print-show ny-months-print">
          {manual.months.map((m) => (
            <div key={m.month} className="ny-month-print">
              <p className="ny-month-print-h">
                <b>{m.month}月</b>
                <span className="ny-chip" style={chipStyle(m.tag)}>
                  {m.tag}
                </span>
                {m.theme}
                <span style={{ color: barColor(m.tag), fontWeight: 700 }}>{m.energy}</span>
              </p>
              <p className="ny-p">{m.spend}</p>
              <p className="ny-caution">
                <span>注意▸</span> {m.caution}
              </p>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* ===== 四半期マップ ===== */}
      <SectionCard id="ny-quarter" no="03" kicker="SEASONS" title="四半期マップ">
        <p className="ny-note">一年を4つの季節で。力を入れる時期と、ゆるめる時期のメリハリを。</p>
        <div className="ny-quarter-grid">
          {QUARTERS.map((q) => {
            const ms = manual.months.filter((m) => q.months.includes(m.month));
            const avg = Math.round(ms.reduce((s, m) => s + m.energy, 0) / ms.length);
            const guide =
              avg >= 66
                ? "攻めどき。大事なスタートはこの時期に。"
                : avg <= 54
                ? "整えどき。休息と仕込みを大切に。"
                : "平常運転。できることを着実に。";
            const isPeak = q.months.includes(manual.peakMonth);
            const notable = ms.filter((m) => m.tag !== "通常");
            return (
              <div key={q.label} className={`ny-quarter ${isPeak ? "ny-quarter-peak" : ""}`}>
                <div className="ny-quarter-head">
                  <span className="ny-quarter-icon">{q.icon}</span>
                  <div>
                    <p className="ny-quarter-label">{q.label}</p>
                    <p className="ny-quarter-name font-mincho">{q.name}</p>
                  </div>
                  {isPeak && <span className="ny-quarter-badge">今年の山</span>}
                </div>
                <div className="ny-bar-track">
                  <div
                    className="ny-bar"
                    style={{ width: `${avg}%`, backgroundColor: avg >= 66 ? "#c0502e" : avg <= 54 ? "#7c5ccb" : "#2f6b5c" }}
                  />
                </div>
                <p className="ny-quarter-avg">平均 {avg} / 100</p>
                <p className="ny-quarter-guide">{guide}</p>
                {notable.length > 0 && (
                  <div className="ny-quarter-chips">
                    {notable.map((m) => (
                      <span key={m.month} className="ny-chip" style={chipStyle(m.tag)}>
                        {m.month}月 {m.tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* ===== 開運日カレンダー（一覧表） ===== */}
      <SectionCard id="ny-calendar" no="04" kicker="CALENDAR" title="ひと月ずつ、予定を立てる">
        <p className="ny-note">
          新月には願いを書き、満月には振り返りを。天赦日は年に数回の最強開運日（✨＝一粒万倍日と重なる日）。
        </p>
        <CalendarTable manual={manual} />
        <p className="ny-callout">
          あなたの勝負月は <b>{manual.peakMonth}月</b>。この月に重なる開運日は、大事なスタートに特におすすめです。
        </p>
      </SectionCard>

      {/* ===== テーマ別（折りたたみ） ===== */}
      <SectionCard id="ny-life" no="05" kicker="LIFE" title="今、気になるのは？">
        <div className="ny-theme-grid">
          {manual.themes.map((th) => (
            <ThemeCard key={th.key} theme={th} />
          ))}
        </div>
      </SectionCard>

      {/* ===== プロフィール（早見表・命式・五行） ===== */}
      <SectionCard id="ny-profile" no="06" kicker="PROFILE" title={`${targetYear}年のあなた`}>
        <p className="ny-subhead">🍀 ラッキー早見表</p>
        <div className="ny-lucky-grid">
          <div className="ny-lucky-tile">
            <span className="ny-swatch" style={{ backgroundColor: manual.yearLucky.color.hex }} />
            <div>
              <p className="ny-charge-k">カラー</p>
              <p className="ny-charge-v">{manual.yearLucky.color.name}</p>
            </div>
          </div>
          <div className="ny-lucky-tile">
            <div>
              <p className="ny-charge-k">ナンバー</p>
              <p className="ny-charge-v ny-charge-num">{manual.yearLucky.number}</p>
            </div>
          </div>
          <div className="ny-lucky-tile">
            <div>
              <p className="ny-charge-k">吉方位</p>
              <p className="ny-charge-v">
                {manual.yearLucky.directions.length ? manual.yearLucky.directions.join("・") : "—"}
              </p>
            </div>
          </div>
          <div className="ny-lucky-tile">
            <div>
              <p className="ny-charge-k">開運キーワード</p>
              <p className="ny-charge-v">{manual.yearLucky.keyword}</p>
            </div>
          </div>
        </div>

        <p className="ny-subhead ny-subhead-mt">⬠ 五行バランス</p>
        <div className="ny-radar-wrap">
          <FiveElementsRadar data={manual.fiveElements} favorable={manual.favorableElement} />
          <p className="ny-radar-note">
            あなたが喜ぶ五行（用神）は <b>{manual.favorableElement}</b>。
            この気に触れると調子が整います。
          </p>
        </div>

        <p className="ny-subhead ny-subhead-mt">⌘ あなたの命式・配置</p>
        <table className="ny-meishiki">
          <tbody>
            {manual.evidence.map((e, i) => (
              <tr key={i}>
                <th>{e.label}</th>
                <td>{e.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>

      {/* ===== 行動プラン（チェックリスト） ===== */}
      <SectionCard id="ny-action" no="07" kicker="ACTION" title="今年、試したいこと">
        <p className="ny-note">このページを開いている間、チェックできます。印刷すれば、今年の目標リストに。</p>
        <div className="ny-checklist">
          {manual.actionPlan.map((a, i) => (
            <label key={i} className="ny-check">
              <input type="checkbox" className="ny-check-box" />
              <span className="ny-check-body">
                <span className="ny-check-title">
                  {a.icon} {a.title}
                </span>
                <span className="ny-check-text">{a.body}</span>
              </span>
            </label>
          ))}
        </div>
      </SectionCard>

      {/* ===== 書き込み欄 ===== */}
      <SectionCard id="ny-notes" no="08" kicker="MY NOTES" title="今年の、わたしの約束">
        <p className="ny-note">手で書き込むと、ぐっと自分のものになります。</p>
        <p className="ny-write-label">今年かなえたい3つのこと</p>
        <div className="ny-write-lines">
          <span className="ny-write-line">1.</span>
          <span className="ny-write-line">2.</span>
          <span className="ny-write-line">3.</span>
        </div>
        <div className="ny-kanji-row">
          <div className="ny-kanji-box">
            <p className="ny-write-label">今年の漢字 一文字</p>
            <div className="ny-kanji-cell" />
          </div>
          <div className="ny-kanji-side">
            <p className="ny-write-label">{manual.peakMonth}月（勝負月）にやること</p>
            <span className="ny-write-line" />
          </div>
        </div>
      </SectionCard>

      {/* ===== 結び（グリーン） ===== */}
      <section className="ny-close pro-chapter">
        <span className="ny-kicker-gold">運命ナビ</span>
        <h2 className="ny-close-title font-mincho">
          {targetYear}年の{manual.name === "あなた" ? "あなた" : `${manual.name}さん`}へ
        </h2>
        {manual.closing.map((p, i) => (
          <p key={i} className="ny-close-p">
            {p}
          </p>
        ))}
        <p className="ny-close-disc">
          ※ 本サービスの結果は自己理解のための参考情報です。人生の重要な判断はご自身の責任で行ってください。
        </p>
      </section>

      <div className="no-print text-center space-x-3 text-[11px] pt-1">
        <Link href="/next-year" className="underline text-[#c4942a]">
          無料版の「来年のあなたの運勢」へ
        </Link>
        <Link href="/premium" className="underline text-[#c4942a]">
          有料版メニュー
        </Link>
      </div>
    </div>
  );
}

/* ============================ 部品 ============================ */

function chipStyle(tag: YearlyManualMonth["tag"]): React.CSSProperties {
  const c = barColor(tag);
  return { backgroundColor: `${c}1a`, color: c };
}

function SectionCard({
  id,
  no,
  kicker,
  title,
  children,
}: {
  id: string;
  no: string;
  kicker: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="ny-section pro-chapter">
      <p className="ny-kicker">
        {no} <span className="ny-kicker-sep">/</span> {kicker}
      </p>
      <h2 className="ny-title font-mincho">{title}</h2>
      {children}
    </section>
  );
}

function Donut({ value }: { value: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const v = Math.min(100, Math.max(0, value));
  const off = c * (1 - v / 100);
  return (
    <svg viewBox="0 0 80 80" className="ny-donut" role="img" aria-label={`総合エネルギー ${value}点`}>
      <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="7" />
      <circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        stroke="#d9b45f"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={off}
        transform="rotate(-90 40 40)"
      />
      <text x="40" y="43" textAnchor="middle" fontSize="21" fontWeight="700" fill="#ffffff">
        {value}
      </text>
      <text x="40" y="55" textAnchor="middle" fontSize="8.5" fill="rgba(255,255,255,0.75)">
        / 100
      </text>
    </svg>
  );
}

function MonthChart({ months, peakMonth }: { months: YearlyManualMonth[]; peakMonth: number }) {
  // 既定の選択月は勝負月。年が変わったら親が key で付け替え、初期値が更新される。
  const [sel, setSel] = useState(peakMonth);
  const cur = months.find((m) => m.month === sel) ?? months[0];
  return (
    <div className="no-print">
      <div className="ny-legend">
        <span>
          <i style={{ background: "#c0502e" }} />勝負
        </span>
        <span>
          <i style={{ background: "#2f6b5c" }} />通常
        </span>
        <span>
          <i style={{ background: "#7c5ccb" }} />整え
        </span>
      </div>
      <div className="ny-chart">
        {months.map((m) => (
          <button
            key={m.month}
            onClick={() => setSel(m.month)}
            className={`ny-col ${m.month === sel ? "ny-col-sel" : ""}`}
          >
            <span className="ny-col-val" style={{ color: barColor(m.tag) }}>
              {m.energy}
            </span>
            <span className="ny-col-bar-wrap">
              <span
                className="ny-col-bar"
                style={{ height: `${Math.max(8, m.energy)}%`, backgroundColor: barColor(m.tag) }}
              />
            </span>
            <span className="ny-col-m">{m.month}</span>
          </button>
        ))}
      </div>
      <p className="ny-chart-hint">気になる月をタップすると、過ごし方が読めます。</p>
      <div className="ny-month-detail" style={{ borderColor: barColor(cur.tag) }}>
        <p className="ny-month-detail-h" style={{ color: barColor(cur.tag) }}>
          {cur.month}月 ・ {cur.tag} ／ {cur.energy}点
        </p>
        <p className="ny-month-detail-theme font-mincho">{cur.theme}</p>
        <p className="ny-p">{cur.spend}</p>
        <p className="ny-caution">
          <span>注意▸</span> {cur.caution}
        </p>
      </div>
    </div>
  );
}

function CalendarTable({ manual }: { manual: YearlyManualResult }) {
  const byMonth = (arr: { month: number; day: number }[], m: number) =>
    arr.filter((d) => d.month === m).map((d) => d.day);
  return (
    <table className="ny-cal">
      <thead>
        <tr>
          <th>月</th>
          <th>点</th>
          <th>新月</th>
          <th>満月</th>
          <th>天赦日</th>
        </tr>
      </thead>
      <tbody>
        {manual.months.map((m) => {
          const tensha = manual.auspicious.tensha.filter((d) => d.month === m.month);
          return (
            <tr key={m.month}>
              <th>{m.month}月</th>
              <td style={{ color: barColor(m.tag), fontWeight: 700 }}>{m.energy}</td>
              <td>{byMonth(manual.auspicious.newMoons, m.month).join("・") || "—"}</td>
              <td>{byMonth(manual.auspicious.fullMoons, m.month).join("・") || "—"}</td>
              <td>
                {tensha.length
                  ? tensha.map((d) => `${d.day}${d.alsoIchiryu ? "✨" : ""}`).join("・")
                  : "—"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function ThemeCard({ theme }: { theme: YearlyManualTheme }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="ny-theme">
      <div className="ny-theme-head">
        <span className="ny-theme-icon">{theme.icon}</span>
        <div>
          <p className="ny-theme-title">{theme.title}</p>
          <p className="ny-theme-sub">{THEME_SUB[theme.key] ?? ""}</p>
        </div>
      </div>
      <button className="ny-theme-toggle no-print" onClick={() => setOpen((v) => !v)}>
        {open ? "▾ 閉じる" : "▸ 詳しい読み解き"}
      </button>
      <div className={`ny-collapse ${open ? "" : "ny-closed"}`}>
        {theme.paragraphs.map((p, i) => (
          <p key={i} className="ny-p">
            {p}
          </p>
        ))}
        <p className="ny-evidence">{theme.evidence}</p>
      </div>
    </div>
  );
}

function ToriBlock({
  label,
  icon,
  children,
}: {
  label: string;
  icon: string;
  children: React.ReactNode;
}) {
  return (
    <div className="ny-tori">
      <p className="ny-tori-label">
        <span className="ny-tori-icon">{icon}</span>
        {label}
      </p>
      {children}
    </div>
  );
}

function FiveElementsRadar({
  data,
  favorable,
}: {
  data: { 木: number; 火: number; 土: number; 金: number; 水: number };
  favorable: string;
}) {
  const cx = 100;
  const cy = 102;
  const R = 66;
  const vals = EL_META.map((e) => data[e.k]);
  const max = Math.max(4, ...vals);
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / 5;
  const at = (i: number, rad: number): [number, number] => [
    cx + rad * Math.cos(ang(i)),
    cy + rad * Math.sin(ang(i)),
  ];
  const poly = EL_META.map((_, i) => at(i, (R * vals[i]) / max).join(",")).join(" ");
  const ring = (f: number) => EL_META.map((_, i) => at(i, R * f).join(",")).join(" ");
  return (
    <svg viewBox="0 0 200 200" className="ny-radar" role="img" aria-label="五行バランス">
      {[0.4, 0.7, 1].map((f) => (
        <polygon key={f} points={ring(f)} fill="none" stroke="#e5ddcc" strokeWidth="1" />
      ))}
      {EL_META.map((_, i) => {
        const [x, y] = at(i, R);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#e5ddcc" strokeWidth="1" />;
      })}
      <polygon points={poly} fill="rgba(196,148,42,0.28)" stroke="#c4942a" strokeWidth="2" />
      {EL_META.map((e, i) => {
        const [x, y] = at(i, R * vals[i] / max);
        return <circle key={i} cx={x} cy={y} r="3" fill={e.color} />;
      })}
      {EL_META.map((e, i) => {
        const [x, y] = at(i, R + 16);
        const isFav = e.k === favorable;
        return (
          <text
            key={e.k}
            x={x}
            y={y + 4}
            textAnchor="middle"
            fontSize="13"
            fontWeight={isFav ? 700 : 500}
            fill={isFav ? "#c4942a" : e.color}
          >
            {e.k}
            {isFav ? "◎" : ""}
          </text>
        );
      })}
    </svg>
  );
}

/* ============================ スタイル ============================ */

const NY_STYLE = `
.ny-doc{
  --forest:#1f3d33; --forest2:#2a5446; --gold:#c4942a; --gold-l:#d9b45f;
  --cream:#f7f2e8; --paper:#ffffff; --ink:#2c2a26; --sub:#857c6c; --line:#ebe2d0;
  color:var(--ink);
}
.ny-doc .font-mincho{ font-family:"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif; }

/* 表紙 */
.ny-hero{ background:linear-gradient(155deg,#244a3d 0%, #1f3d33 58%, #1a332b 100%);
  border-radius:20px; padding:22px 20px 20px; color:#fff; box-shadow:0 16px 40px -22px rgba(20,50,35,.8); }
.ny-hero-top{ display:flex; justify-content:space-between; align-items:center; }
.ny-kicker-gold{ font-size:10px; letter-spacing:.18em; font-weight:700; color:var(--gold-l); }
.ny-hero-badge{ font-size:10px; background:rgba(217,180,95,.18); color:var(--gold-l); border:1px solid rgba(217,180,95,.4); border-radius:999px; padding:2px 9px; }
.ny-hero-main{ display:flex; align-items:center; justify-content:space-between; gap:14px; margin-top:12px; }
.ny-hero-title{ font-size:23px; line-height:1.45; font-weight:700; }
.ny-hero-energy-label{ font-size:11px; color:rgba(255,255,255,.72); margin-top:8px; }
.ny-hero-energy-label b{ color:var(--gold-l); font-size:15px; }
.ny-donut{ width:96px; height:96px; flex:0 0 96px; }
.ny-hero-theme{ margin-top:14px; border-top:1px solid rgba(255,255,255,.14); padding-top:14px; }
.ny-hero-season{ font-size:14px; color:rgba(255,255,255,.88); }
.ny-hero-word{ font-size:34px; line-height:1.2; font-weight:700; color:var(--gold-l); margin-top:2px; }
.ny-hero-sub{ font-size:12.5px; color:rgba(255,255,255,.8); }
.ny-hero-nudge{ font-size:12px; color:var(--gold-l); margin-top:10px; }

/* ナビ */
.ny-nav{ display:flex; flex-wrap:wrap; gap:6px; }
.ny-nav-item{ font-size:11.5px; color:var(--forest); background:var(--paper); border:1px solid var(--line);
  border-radius:999px; padding:5px 12px; text-decoration:none; }
.ny-nav-item:hover{ border-color:var(--gold); }

/* セクション */
.ny-section{ background:var(--paper); border:1px solid var(--line); border-radius:18px; padding:20px 18px;
  box-shadow:0 10px 26px -22px rgba(90,70,30,.5); }
.ny-kicker{ font-size:10.5px; letter-spacing:.12em; font-weight:700; color:var(--gold); }
.ny-kicker-sep{ opacity:.5; }
.ny-title{ font-size:21px; font-weight:700; color:#223; line-height:1.4; margin:4px 0 12px; }
.ny-subhead{ font-size:13px; font-weight:700; color:var(--forest); margin-bottom:8px; }
.ny-subhead-mt{ margin-top:18px; }
.ny-p{ font-size:13px; line-height:1.9; color:#34302a; margin:0 0 9px; }
.ny-p:last-child{ margin-bottom:0; }
.ny-note{ font-size:11.5px; color:var(--sub); margin:0 0 10px; }
.ny-lead{ font-size:14px; line-height:1.85; color:var(--forest); background:var(--cream);
  border-left:3px solid var(--gold); border-radius:0 10px 10px 0; padding:11px 13px; margin:0 0 14px; }
.ny-callout{ font-size:12.5px; color:#34302a; background:var(--cream); border-radius:12px; padding:11px 13px; margin-top:10px; }
.ny-callout b{ color:#c0502e; }
.ny-caution{ font-size:11.5px; color:var(--sub); margin:2px 0 0; }
.ny-caution span{ color:var(--gold); }

/* トリセツ */
.ny-tori{ margin-bottom:14px; }
.ny-tori-label{ font-size:12.5px; font-weight:700; color:var(--forest); margin:0 0 6px;
  display:flex; align-items:center; gap:6px; border-bottom:1px dashed var(--line); padding-bottom:5px; }
.ny-ul{ list-style:none; margin:0; padding:0; }
.ny-ul li{ font-size:12.5px; line-height:1.75; color:#34302a; padding:3px 0 3px 15px; position:relative; }
.ny-ul li::before{ content:"・"; position:absolute; left:0; color:var(--gold); }
.ny-src{ display:inline-block; font-size:10px; color:var(--gold); background:rgba(196,148,42,.1);
  border-radius:4px; padding:0 5px; margin-right:6px; }
.ny-charge{ display:grid; grid-template-columns:1fr 1fr; gap:8px; }
.ny-charge-tile{ display:flex; align-items:center; gap:9px; background:var(--cream); border-radius:10px; padding:9px 11px; }
.ny-charge-k{ font-size:10px; color:var(--sub); }
.ny-charge-v{ font-size:14px; font-weight:700; color:#34302a; }
.ny-charge-num{ color:#c0502e; font-size:18px; }
.ny-swatch{ width:24px; height:24px; border-radius:50%; flex:0 0 24px; border:1px solid rgba(0,0,0,.08);
  box-shadow:inset 0 2px 4px rgba(0,0,0,.14); }
.ny-trouble-row{ display:flex; flex-wrap:wrap; gap:4px 10px; font-size:12px; padding:5px 0; border-top:1px dashed var(--line); }
.ny-trouble-row:first-child{ border-top:0; }
.ny-trouble-sym{ color:var(--forest); font-weight:600; }
.ny-trouble-act{ color:#34302a; }
.ny-forothers{ background:linear-gradient(135deg,rgba(196,148,42,.1),var(--cream)); border-radius:12px; padding:12px 14px; }
.ny-forothers-label{ font-size:10.5px; letter-spacing:.1em; color:var(--gold); font-weight:700; }
.ny-forothers-text{ font-size:13px; line-height:1.85; color:var(--forest); margin-top:3px; }

/* 年間グラフ */
.ny-legend{ display:flex; gap:14px; font-size:11px; color:var(--sub); margin-bottom:8px; }
.ny-legend span{ display:flex; align-items:center; gap:4px; }
.ny-legend i{ width:9px; height:9px; border-radius:50%; display:inline-block; }
.ny-chart{ display:flex; align-items:flex-end; gap:2px; height:148px; }
.ny-col{ flex:1; display:flex; flex-direction:column; align-items:center; gap:3px; background:none; border:0;
  padding:4px 0 0; border-radius:8px; cursor:pointer; height:100%; }
.ny-col-sel{ background:var(--cream); }
.ny-col-val{ font-size:10px; font-weight:700; font-variant-numeric:tabular-nums; }
.ny-col-bar-wrap{ flex:1; width:62%; display:flex; align-items:flex-end; }
.ny-col-bar{ width:100%; border-radius:5px 5px 0 0; }
.ny-col-m{ font-size:9.5px; color:var(--sub); }
.ny-chart-hint{ font-size:11px; color:var(--sub); margin:8px 0 10px; }
.ny-month-detail{ border-left:4px solid; background:var(--cream); border-radius:0 12px 12px 0; padding:12px 14px; }
.ny-month-detail-h{ font-size:12px; font-weight:700; }
.ny-month-detail-theme{ font-size:17px; font-weight:700; color:#223; margin:2px 0 8px; }
.ny-months-print{ margin-top:10px; }
.ny-month-print{ padding:8px 0; border-top:1px solid var(--line); }
.ny-month-print-h{ font-size:13px; display:flex; align-items:center; gap:8px; margin:0 0 4px; }

/* 四半期 */
.ny-quarter-grid{ display:grid; grid-template-columns:1fr 1fr; gap:10px; }
.ny-quarter{ border:1px solid var(--line); border-radius:13px; padding:12px; }
.ny-quarter-peak{ border-color:var(--gold); background:linear-gradient(160deg,rgba(196,148,42,.08),#fff); }
.ny-quarter-head{ display:flex; align-items:center; gap:8px; }
.ny-quarter-icon{ font-size:20px; }
.ny-quarter-label{ font-size:10px; color:var(--sub); }
.ny-quarter-name{ font-size:14px; font-weight:700; color:#223; }
.ny-quarter-badge{ margin-left:auto; font-size:9px; background:var(--gold); color:#fff; border-radius:999px; padding:2px 7px; }
.ny-bar-track{ background:#efe8da; border-radius:999px; height:5px; margin:9px 0 5px; overflow:hidden; }
.ny-bar{ height:100%; border-radius:999px; }
.ny-quarter-avg{ font-size:10.5px; color:var(--sub); }
.ny-quarter-guide{ font-size:12px; color:#34302a; margin-top:4px; line-height:1.6; }
.ny-quarter-chips{ display:flex; flex-wrap:wrap; gap:4px; margin-top:7px; }
.ny-chip{ font-size:10.5px; border-radius:999px; padding:2px 8px; white-space:nowrap; }

/* カレンダー表 */
.ny-cal{ width:100%; border-collapse:collapse; font-size:12px; }
.ny-cal th, .ny-cal td{ padding:7px 5px; text-align:center; border-bottom:1px solid var(--line); }
.ny-cal thead th{ font-size:10.5px; color:var(--sub); font-weight:700; background:var(--cream); }
.ny-cal tbody th{ text-align:left; font-weight:700; color:#223; white-space:nowrap; }
.ny-cal tbody tr:nth-child(even){ background:#fbf8f1; }

/* テーマ別 */
.ny-theme-grid{ display:flex; flex-direction:column; gap:10px; }
.ny-theme{ border:1px solid var(--line); border-radius:13px; padding:12px 13px; background:var(--cream); }
.ny-theme-head{ display:flex; align-items:center; gap:10px; }
.ny-theme-icon{ font-size:20px; }
.ny-theme-title{ font-size:14px; font-weight:700; color:#223; }
.ny-theme-sub{ font-size:11px; color:var(--sub); }
.ny-theme-toggle{ font-size:11.5px; color:var(--gold); background:none; border:0; padding:8px 0 0; cursor:pointer; }
.ny-collapse{ margin-top:8px; }
.ny-evidence{ font-size:10px; color:var(--sub); border-top:1px solid var(--line); padding-top:7px; margin-top:4px; line-height:1.6; }

/* プロフィール */
.ny-lucky-grid{ display:grid; grid-template-columns:1fr 1fr; gap:8px; }
.ny-lucky-tile{ display:flex; align-items:center; gap:9px; background:var(--cream); border-radius:10px; padding:9px 11px; }
.ny-radar-wrap{ text-align:center; }
.ny-radar{ width:200px; height:200px; max-width:70%; }
.ny-radar-note{ font-size:11.5px; color:#34302a; margin-top:2px; }
.ny-radar-note b{ color:var(--gold); }
.ny-meishiki{ width:100%; border-collapse:collapse; font-size:12px; }
.ny-meishiki th{ text-align:left; color:var(--sub); font-weight:600; width:92px; vertical-align:top; padding:6px 8px 6px 0; border-top:1px dashed var(--line); }
.ny-meishiki td{ color:#34302a; padding:6px 0; border-top:1px dashed var(--line); line-height:1.5; }
.ny-meishiki tr:first-child th, .ny-meishiki tr:first-child td{ border-top:0; }

/* 行動チェックリスト */
.ny-checklist{ display:flex; flex-direction:column; gap:8px; }
.ny-check{ display:flex; gap:10px; background:var(--cream); border-radius:11px; padding:11px 13px; cursor:pointer; }
.ny-check-box{ width:18px; height:18px; flex:0 0 18px; margin-top:2px; accent-color:#2f6b5c; }
.ny-check-title{ font-size:13px; font-weight:700; color:#223; display:block; }
.ny-check-text{ font-size:12px; color:#4a4238; line-height:1.6; display:block; margin-top:2px; }

/* 書き込み欄 */
.ny-write-label{ font-size:11.5px; color:var(--forest); font-weight:700; margin:6px 0 8px; }
.ny-write-lines{ display:flex; flex-direction:column; gap:20px; margin-bottom:18px; }
.ny-write-line{ display:block; border-bottom:1.5px solid var(--line); height:20px; font-size:12px; color:var(--sub); padding-left:2px; }
.ny-kanji-row{ display:flex; gap:14px; align-items:flex-start; }
.ny-kanji-box{ flex:0 0 auto; }
.ny-kanji-cell{ width:74px; height:74px; border:1.5px solid var(--line); border-radius:10px; background:var(--cream); }
.ny-kanji-side{ flex:1; }

/* 結び */
.ny-close{ background:linear-gradient(150deg,#244a3d,#1f3d33); border-radius:20px; padding:22px 20px; color:#fff;
  box-shadow:0 16px 40px -22px rgba(20,50,35,.8); }
.ny-close-title{ font-size:21px; font-weight:700; color:var(--gold-l); margin:6px 0 10px; }
.ny-close-p{ font-size:13px; line-height:1.95; color:rgba(255,255,255,.92); margin:0 0 9px; }
.ny-close-disc{ font-size:10px; color:rgba(255,255,255,.6); margin-top:10px; line-height:1.6; }

/* 折りたたみ：画面では隠す／印刷では開く */
.ny-closed{ display:none; }

@media print{
  .ny-doc, .ny-doc *{ -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; }
  .ny-closed{ display:block !important; }
  .ny-section, .ny-hero, .ny-close{ box-shadow:none !important; }
  .ny-theme-toggle{ display:none !important; }
}
`;

/* ============================ 未購入：案内画面 ============================ */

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
          <strong className="text-accent-orange">あなたのトリセツ（性格・強み）</strong>、
          <strong className="text-accent-orange">12ヶ月それぞれの過ごし方</strong>、
          <strong className="text-accent-orange">仕事・お金・人間関係・健康のテーマ別深掘り</strong>、
          そして
          <strong className="text-accent-orange">ラッキー早見表・開運日カレンダー</strong>
          まで。グラフ入りで、印刷・PDF保存して手元に置けます。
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
            "あなたのトリセツ（使い方・お手入れ・困ったとき・周りの人へ）",
            "年間グラフと12ヶ月の過ごし方／四半期マップ（春夏秋冬）",
            `${thisYear}年の開運日カレンダー（天赦日・新月・満月の一覧表）`,
            "テーマ別の深掘り：仕事・キャリア／お金／人間関係／健康",
            "ラッキー早見表・五行バランス・今年の書き込み欄／印刷・PDF対応",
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
        <span className="text-muted/50 mx-2">|</span>
        <Link href="/law" className="underline text-accent-gold">
          特定商取引法に基づく表記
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
    )}&currency=JPY&intent=capture&locale=ja_JP`;
    script.async = true;
    script.onload = render;
    document.body.appendChild(script);
  }, []);

  return <div id={containerId} />;
}
