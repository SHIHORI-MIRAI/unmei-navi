"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  loadProfile,
  loadOracleDraws,
  saveOracleDraw,
} from "@/lib/storage";
import {
  ANNOUNCEMENTS,
  announcementText,
  unseenNewsCount,
} from "@/lib/announcements";
import { useI18n } from "@/lib/i18n/provider";
import type { DictKey } from "@/lib/i18n/dict";
import {
  calcNumerology,
  calcLuckyInfo,
  generateDailyMessage,
  drawTodayCard,
  getCardById,
  getMoonCountdown,
  getSpecialDays,
  type NumerologyResult,
  type LuckyInfo,
  type DailyMessage,
  type OracleCard,
  type MoonCountdown,
  type SpecialDay,
} from "@/lib/divination";

/** 今日の日付文字列（YYYY-MM-DD）とランダムID。オラクル画面と同じ方式。 */
function getTodayString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function makeId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

const GUIDE_BANNER_KEY = "unmei-guide-banner-dismissed";

/** ホームの機能メニュー（水彩アイコン＋カードごとの淡い色味） */
const MENU_ITEMS: {
  href: string;
  titleKey: DictKey;
  subtitleKey: DictKey;
  icon: string;
  bg: string;
}[] = [
  {
    href: "/yearly",
    titleKey: "home.menu.yearly.title",
    subtitleKey: "home.menu.yearly.subtitle",
    icon: "/menu/year.png",
    bg: "linear-gradient(135deg, rgba(245,158,11,0.10), rgba(255,255,255,0.55))",
  },
  {
    href: "/monthly",
    titleKey: "home.menu.monthly.title",
    subtitleKey: "home.menu.monthly.subtitle",
    icon: "/menu/month.png",
    bg: "linear-gradient(135deg, rgba(167,139,250,0.12), rgba(255,255,255,0.55))",
  },
  {
    href: "/compatibility",
    titleKey: "home.menu.compat.title",
    subtitleKey: "home.menu.compat.subtitle",
    icon: "/menu/compat.png",
    bg: "linear-gradient(135deg, rgba(244,114,182,0.12), rgba(255,255,255,0.55))",
  },
  {
    href: "/matrix",
    titleKey: "home.menu.matrix.title",
    subtitleKey: "home.menu.matrix.subtitle",
    icon: "/menu/matrix.png",
    bg: "linear-gradient(135deg, rgba(139,92,246,0.12), rgba(255,255,255,0.55))",
  },
  {
    href: "/oracle",
    titleKey: "home.menu.oracle.title",
    subtitleKey: "home.menu.oracle.subtitle",
    icon: "/menu/oracle.png",
    bg: "linear-gradient(135deg, rgba(217,180,74,0.12), rgba(255,255,255,0.55))",
  },
];

/** 初回ウェルカム画面の4つのベネフィット（水彩アイコン） */
const WELCOME_BENEFITS: { icon: string; labelKey: DictKey }[] = [
  { icon: "/welcome/benefit-star.png", labelKey: "home.benefit.star" },
  { icon: "/welcome/benefit-moon.png", labelKey: "home.benefit.moon" },
  { icon: "/welcome/benefit-book.png", labelKey: "home.benefit.book" },
  { icon: "/welcome/benefit-crystal.png", labelKey: "home.benefit.crystal" },
];

/** イラストの左端をカード背景になじませる共通マスク */
const LEFT_FADE: CSSProperties = {
  WebkitMaskImage: "linear-gradient(to right, transparent, #000 42%)",
  maskImage: "linear-gradient(to right, transparent, #000 42%)",
};

/** 今日のメッセージから「吉方位」の一文を切り出す（本文と分けて強調表示するため）。 */
function splitLuckyDirection(
  message: string,
  isKo: boolean
): { body: string; direction: string | null } {
  const marker = isKo ? " 길방위는" : "。吉方位は";
  const idx = message.indexOf(marker);
  if (idx === -1) return { body: message, direction: null };
  const body = isKo ? message.slice(0, idx) : message.slice(0, idx) + "。";
  const rest = message.slice(idx + marker.length).trim();
  const direction = isKo ? `길방위는 ${rest}` : `吉方位は${rest}`;
  return { body, direction };
}

/** ラッキー情報の1枚（水彩イラスト背景＋ゴールドの額縁＋明朝の値）。見本のラッキーカード風。 */
function LuckyCard({
  img,
  label,
  delay,
  tint,
  children,
}: {
  img: string;
  label: string;
  delay?: string;
  /** 指定すると、カード背景をその日の色に染める（ラッキーカラー用）。 */
  tint?: string;
  children: ReactNode;
}) {
  return (
    <div
      className="animate-fade-up relative overflow-hidden rounded-[20px] border border-accent-gold/40 shadow-sm aspect-square"
      style={{ animationDelay: delay, isolation: "isolate" }}
    >
      <img
        src={img}
        alt=""
        aria-hidden
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover"
      />
      {/* ラッキーカラー：背景をその日の色に寄せて、宝石・色名と統一する */}
      {tint && (
        <span
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          style={{ background: tint, mixBlendMode: "color", opacity: 0.6 }}
        />
      )}
      {/* 下部の文字を読みやすくする淡いスクリム */}
      <div
        className="absolute inset-x-0 bottom-0 h-3/5 pointer-events-none"
        style={{
          background:
            "linear-gradient(to top, rgba(255,251,245,0.72), rgba(255,251,245,0.12) 55%, rgba(255,251,245,0))",
        }}
      />
      {/* 内側のゴールド額縁 */}
      <div
        className="absolute inset-[6px] rounded-[14px] pointer-events-none"
        style={{
          border: "1px solid rgba(255,255,255,0.6)",
          boxShadow: "inset 0 0 0 1px rgba(196,148,42,0.2)",
        }}
      />
      <div
        className="absolute top-3 left-3.5 z-10 flex items-center gap-1.5 text-[12.5px] font-bold"
        style={{ color: "#5a3f26", textShadow: "0 1px 2px rgba(255,255,255,0.7)" }}
      >
        <span className="text-accent-gold text-[11px]">✦</span>
        {label}
      </div>
      <div className="absolute inset-x-0 bottom-4 z-10 flex flex-col items-center">
        {children}
      </div>
    </div>
  );
}

/** 見本の宝石画像（切り出し・グレースケール）を、その日のラッキーカラーの色で染めて表示する。
 *  画像のファセット/輝きはそのまま、色だけ lucky.color.hex に追従（mix-blend-mode: luminosity）。 */
function LuckyGem({ hex, size = 52 }: { hex: string; size?: number }) {
  const gem = "/home/lucky-gem.webp";
  const maskStyle = {
    WebkitMaskImage: `url(${gem})`,
    maskImage: `url(${gem})`,
    WebkitMaskSize: "contain",
    maskSize: "contain",
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
  } as const;
  return (
    <span
      className="relative inline-block pointer-events-none"
      style={{
        width: size,
        height: size,
        isolation: "isolate",
        filter: `drop-shadow(0 2px 5px ${hex}66)`,
      }}
      aria-hidden
    >
      {/* その日の色の宝石シルエット（画像のアルファでマスク） */}
      <span
        className="absolute inset-0"
        style={{ background: hex, ...maskStyle }}
      />
      {/* 宝石のファセット・輝きを重ねて着色（luminosity合成） */}
      <img
        src={gem}
        alt=""
        aria-hidden
        className="absolute inset-0 w-full h-full select-none"
        style={{ mixBlendMode: "luminosity" }}
      />
    </span>
  );
}

/** 月齢から、ポジティブな過ごし方の一言を返す（開運日の説明文とは別の、やわらかな気分の一言）。 */
function moonTagline(age: number, isKo: boolean): string {
  if (age < 1.8) return isKo ? "새로운 소원을 그릴 때." : "新しい願いを描くとき。";
  if (age < 13) return isKo ? "조금씩 키워 갈 때." : "少しずつ育てていくとき。";
  if (age < 16.6) return isKo ? "가득 찬 결실을 느낄 때." : "満ちた実りを味わうとき。";
  if (age < 23.9) return isKo ? "어깨의 힘을 빼고 가다듬을 때." : "肩の力を抜いて整えるとき。";
  return isKo ? "고요히 쉬며 다음을 기다릴 때." : "静かに休み、次を待つとき。";
}

/** 「次の新月まで あと{n}日」の {n} を大きく表示する。{n} が無ければそのまま返す。 */
function renderCountdown(tmpl: string, n: number): ReactNode {
  if (!tmpl.includes("{n}")) return tmpl;
  const [before, after] = tmpl.split("{n}");
  return (
    <>
      {before}
      <span className="font-mincho text-xl font-bold text-[#f6e6b4] mx-0.5 align-baseline">
        {n}
      </span>
      {after}
    </>
  );
}

export default function Home() {
  const { t, lang } = useI18n();
  const [hasProfile, setHasProfile] = useState(false);
  const [daily, setDaily] = useState<DailyMessage | null>(null);
  const [lucky, setLucky] = useState<LuckyInfo | null>(null);
  const [numerology, setNumerology] = useState<NumerologyResult | null>(null);
  const [showGuideBanner, setShowGuideBanner] = useState(false);
  const [newsCount, setNewsCount] = useState(0);
  // 今日の一枚
  const [todayCard, setTodayCard] = useState<OracleCard | null>(null);
  const [cardRevealed, setCardRevealed] = useState(false);
  // 月の満ち欠け・開運日
  const [moon, setMoon] = useState<MoonCountdown | null>(null);
  const [specialDays, setSpecialDays] = useState<SpecialDay[]>([]);

  useEffect(() => {
    setNewsCount(unseenNewsCount());
    const profile = loadProfile();
    if (!profile) return;
    setHasProfile(true);

    const today = new Date();
    const num = calcNumerology(profile.birthDate, today, lang);
    setNumerology(num);
    setDaily(generateDailyMessage(profile.birthDate, today, lang));
    setLucky(calcLuckyInfo(today, num.lifePathNumber, lang));

    // 今日の一枚：すでに今日めくっていれば表に出す
    const todayStr = getTodayString();
    const todayDraw = loadOracleDraws().find(
      (d) => d.date === todayStr && d.mode === "today"
    );
    if (todayDraw) {
      const card = getCardById(todayDraw.cardId, lang);
      setTodayCard(card ?? null);
      setCardRevealed(!!card);
    } else {
      setTodayCard(null);
      setCardRevealed(false);
    }

    // 月の満ち欠け・開運日
    setMoon(getMoonCountdown(today, lang));
    setSpecialDays(getSpecialDays(today, lang));

    // ガイドバナーは閉じたフラグがなければ表示
    if (typeof window !== "undefined") {
      setShowGuideBanner(localStorage.getItem(GUIDE_BANNER_KEY) !== "1");
    }
  }, [lang]);

  /** 今日の一枚をめくる（日付＋ライフパスから決定的に選び、記録を残す）。 */
  function drawTodayOne() {
    if (cardRevealed) return;
    const card = drawTodayCard(new Date(), numerology?.lifePathNumber ?? 0, lang);
    setTodayCard(card);
    setCardRevealed(true);
    saveOracleDraw({
      id: makeId(),
      date: getTodayString(),
      cardId: card.id,
      mode: "today",
      createdAt: new Date().toISOString(),
    });
  }

  function dismissGuideBanner() {
    setShowGuideBanner(false);
    if (typeof window !== "undefined") {
      localStorage.setItem(GUIDE_BANNER_KEY, "1");
    }
  }

  if (!hasProfile) {
    return (
      <div className="space-y-6">
        {/* ようこそカード */}
        <section className="animate-fade-up relative overflow-hidden rounded-3xl border border-card-border shadow-sm bg-gradient-to-br from-card-bg via-card-bg to-[#ece4f7] p-5 min-h-[210px]">
          {/* コンパス＋クリスタルの水彩イラスト */}
          <img
            src="/welcome/hero.png"
            alt=""
            aria-hidden
            className="pointer-events-none select-none absolute top-1/2 -translate-y-1/2 -right-2 w-36 float-slow"
            style={{
              WebkitMaskImage: "radial-gradient(circle at 60% 50%, #000 58%, transparent 80%)",
              maskImage: "radial-gradient(circle at 60% 50%, #000 58%, transparent 80%)",
            }}
          />
          <div className="relative z-10 space-y-3.5 pr-28">
            <div className="flex items-center gap-1.5 text-accent-gold text-sm">
              <span className="sparkle">✦</span>
              <span>{t("home.welcome.greeting")}</span>
            </div>
            <p className="font-mincho text-xl font-bold text-foreground leading-relaxed">
              {t("home.welcome.title")}
            </p>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 mt-1 px-6 py-3 rounded-full text-white text-sm font-bold shadow-md bg-gradient-to-r from-accent-orange to-accent-gold hover:opacity-90 transition-opacity"
            >
              {t("home.welcome.cta")} <span className="sparkle">✦</span>
            </Link>
          </div>
        </section>

        {/* 4つのベネフィット */}
        <div className="animate-fade-up grid grid-cols-4 gap-2" style={{ animationDelay: "0.08s" }}>
          {WELCOME_BENEFITS.map((b) => (
            <div key={b.labelKey} className="flex flex-col items-center gap-1.5 text-center">
              <span className="w-16 h-16 rounded-full overflow-hidden border border-accent-gold/25 bg-card-bg shadow-sm">
                <img src={b.icon} alt="" className="w-full h-full object-cover" />
              </span>
              <span className="text-[10px] leading-tight text-muted whitespace-pre-line">
                {t(b.labelKey)}
              </span>
            </div>
          ))}
        </div>

        <p className="text-center text-xs text-muted/60 px-4">
          {t("common.disclaimer")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* お知らせバナー（未読の更新があるときだけ・目立つ演出） */}
      {newsCount > 0 && ANNOUNCEMENTS.length > 0 && (
        <Link
          href="/news"
          className="animate-fade-up block relative overflow-hidden rounded-2xl p-4 shadow-md ring-2 ring-accent-orange/40 hover:ring-accent-orange/70 transition-all"
          style={{
            background:
              "linear-gradient(120deg, rgba(249,115,22,0.18), rgba(234,179,8,0.14), rgba(255,255,255,0.65))",
          }}
        >
          <div className="flex items-center gap-3">
            {/* 開いた直後だけ数回揺れて静止するベル */}
            <span className="flex-shrink-0 w-11 h-11 rounded-xl bg-white/80 flex items-center justify-center text-2xl shadow-inner">
              <span className="animate-bell origin-top">🔔</span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="news-pop inline-flex items-center text-[11px] font-extrabold tracking-wide text-white bg-accent-orange px-2 py-0.5 rounded-full shadow-sm">
                  NEW
                </span>
                <span className="text-[11px] font-bold text-accent-orange">
                  {lang === "ko"
                    ? `새 소식 ${newsCount}건`
                    : `新着 ${newsCount}件`}
                </span>
              </div>
              <p className="text-sm font-bold text-foreground truncate mt-1">
                {announcementText(ANNOUNCEMENTS[0], lang).title}
              </p>
              <p className="text-[11px] text-accent-orange/90 font-medium mt-0.5">
                {lang === "ko" ? "탭해서 확인하기 →" : "タップして見る →"}
              </p>
            </div>
            <span className="text-accent-orange text-xl flex-shrink-0">→</span>
          </div>
        </Link>
      )}

      {/* 使い方ガイドバナー（初回のみ） */}
      {showGuideBanner && (
        <section className="animate-fade-up relative overflow-hidden bg-gradient-to-br from-accent-gold/10 via-card-bg to-accent-orange/10 border border-accent-gold/30 rounded-3xl p-5 shadow-sm">
          {/* 水彩の月＋星の装飾（/decorations/moon-stars.png を置くと表示） */}
          <div
            className="deco float-slow top-3 -right-3 w-32 h-32 opacity-90"
            style={{ backgroundImage: "url('/decorations/moon-stars.png')" }}
          />
          <div className="relative z-10 flex items-start gap-4">
            <span className="flex-shrink-0 w-14 h-14 rounded-2xl bg-accent-gold/15 flex items-center justify-center text-2xl shadow-inner">
              📖
            </span>
            <div className="flex-1 min-w-0 space-y-2">
              <p className="font-mincho text-lg font-bold text-accent-gold tracking-wide">
                {t("home.guide.title")}
              </p>
              <p className="text-xs text-foreground/80 leading-relaxed max-w-[15rem]">
                {t("home.guide.body")}
              </p>
              <div className="flex items-center gap-3 pt-1.5">
                <Link
                  href="/guide"
                  className="text-xs bg-accent-orange text-white px-4 py-2 rounded-full shadow-sm hover:bg-accent-light transition-colors"
                >
                  {t("home.guide.cta")}
                </Link>
                <button
                  onClick={dismissGuideBanner}
                  className="text-[11px] text-muted hover:text-foreground"
                >
                  {t("common.close")}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 今日のメッセージ（紺の夜空カード） */}
      <section
        className="animate-fade-up relative overflow-hidden rounded-3xl border border-[#2b2a55] shadow-md min-h-[200px]"
        style={{
          background:
            "linear-gradient(120deg, #191634 0%, #221a46 52%, #2a1f52 100%)",
          animationDelay: "0.05s",
        }}
      >
        {/* 水彩イラスト（コンパス・羽・月・アメジスト） */}
        <img
          src="/home/msg-dark.webp"
          alt=""
          aria-hidden
          className="pointer-events-none select-none absolute top-0 right-0 h-full w-[46%] object-cover object-center"
          style={LEFT_FADE}
        />
        {/* 金の内枠 */}
        <div className="absolute inset-2 rounded-[1.4rem] border border-accent-gold/25 pointer-events-none" />

        <div className="relative z-10 space-y-2.5 p-5 pr-[42%]">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-accent-gold sparkle">✦</span>
            <span className="text-[#f0e6c8] font-medium tracking-wide">
              {t("home.todayMessage")}
            </span>
            <span className="h-px flex-1 bg-gradient-to-r from-accent-gold/50 to-transparent" />
          </div>
          {daily ? (
            (() => {
              const { body, direction } = splitLuckyDirection(
                daily.message,
                lang === "ko"
              );
              return (
                <>
                  <p
                    className="font-mincho text-xl font-medium text-white leading-relaxed"
                    style={{ textShadow: "0 1px 8px rgba(0,0,0,0.35)" }}
                  >
                    {body}
                  </p>
                  {direction && (
                    <p className="flex items-center gap-1.5 font-mincho text-base font-bold text-accent-gold">
                      <span className="text-lg leading-none">✴</span>
                      {direction}
                    </p>
                  )}
                  <p className="text-xs text-white/55 pt-0.5">{daily.source}</p>
                </>
              );
            })()
          ) : (
            <p className="font-mincho text-xl text-white/90">
              {t("common.calculating")}
            </p>
          )}
        </div>
      </section>

      {/* 今日の注意点 */}
      <section className="animate-fade-up relative overflow-hidden rounded-3xl border border-card-border shadow-sm bg-gradient-to-r from-card-bg via-card-bg to-[#ece4f7] p-5 min-h-[112px]" style={{ animationDelay: "0.12s" }}>
        {/* 水彩イラスト（キャンドル・花） */}
        <img
          src="/home/candle.png"
          alt=""
          aria-hidden
          className="pointer-events-none select-none absolute top-0 right-0 h-full w-[34%] object-cover object-center"
          style={LEFT_FADE}
        />
        <div className="relative z-10 space-y-3 pr-[32%]">
          <div className="flex items-center gap-2 text-accent-orange text-sm">
            <span className="float-slow">☾</span>
            <span>{t("home.todayCaution")}</span>
          </div>
          <p className="font-mincho text-foreground/80 leading-relaxed">
            {daily?.caution ?? t("common.calculating")}
          </p>
        </div>
      </section>

      {/* 今日の一枚（毎日ひける・金の二重額縁＋水彩ヒーロー、見本に忠実） */}
      <section
        className="animate-fade-up relative overflow-hidden rounded-3xl shadow-md"
        style={{ animationDelay: "0.15s" }}
      >
        {/* 水彩ヒーローの背景（朝日の湖・牡丹） */}
        <img
          src="/home/today-hero.webp"
          alt=""
          aria-hidden
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover"
        />
        {/* 上下のクリームのベール（文字を読みやすく） */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,250,240,0.40) 0%, rgba(255,250,240,0.08) 28%, rgba(255,250,240,0.10) 60%, rgba(255,250,240,0.66) 100%)",
          }}
        />
        {/* 金の二重額縁 */}
        <div
          className="absolute inset-0 rounded-3xl pointer-events-none"
          style={{ boxShadow: "inset 0 0 0 2px rgba(196,148,42,0.78)" }}
        />
        <div className="absolute inset-[7px] rounded-[1.4rem] border border-accent-gold/55 pointer-events-none" />
        {/* 四隅の金の飾り */}
        {[
          { pos: "top-3 left-3", t: "none" },
          { pos: "top-3 right-3", t: "scaleX(-1)" },
          { pos: "bottom-3 left-3", t: "scaleY(-1)" },
          { pos: "bottom-3 right-3", t: "scale(-1,-1)" },
        ].map((c, i) => (
          <span
            key={i}
            aria-hidden
            className={`absolute ${c.pos} pointer-events-none`}
            style={{ transform: c.t }}
          >
            <svg width="30" height="30" viewBox="0 0 30 30" fill="none">
              <path d="M3 3h11" stroke="#c4942a" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M3 3v11" stroke="#c4942a" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M3 3c7 2 9 8 7 14" stroke="#d9b45a" strokeWidth="1" fill="none" strokeLinecap="round" />
              <circle cx="10.2" cy="17.4" r="1.25" fill="#c4942a" />
              <path d="M6.5 6.5c3 .6 4.2 2.4 4.6 4.8" stroke="#e0c06a" strokeWidth="0.8" fill="none" strokeLinecap="round" />
            </svg>
          </span>
        ))}

        <div className="relative z-10 px-5 pt-5 pb-6">
          {/* タイトル（金の飾り罫） */}
          <div className="flex items-center justify-center gap-2 mb-1">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-accent-gold/70" />
            <span className="text-accent-gold text-xs sparkle">✦</span>
            <h3
              className="font-mincho text-2xl font-bold text-foreground tracking-wide"
              style={{ textShadow: "0 1px 7px rgba(255,250,240,0.95)" }}
            >
              {t("home.todayCard.title")}
            </h3>
            <span className="text-accent-gold text-xs sparkle">✦</span>
            <span className="h-px w-8 bg-gradient-to-l from-transparent to-accent-gold/70" />
          </div>

          {!cardRevealed ? (
            <button
              type="button"
              onClick={drawTodayOne}
              className="w-full flex flex-col items-center gap-4 pt-3 group"
            >
              {/* 伏せたカード（水彩イラスト） */}
              <span className="relative block w-36 transition-transform duration-300 group-active:scale-95 group-hover:-translate-y-1">
                <span
                  className="absolute -inset-3 rounded-[1.7rem] pointer-events-none"
                  style={{
                    background:
                      "radial-gradient(closest-side, rgba(244,213,138,0.65), rgba(244,213,138,0))",
                  }}
                />
                <img
                  src="/home/today-card.webp"
                  alt=""
                  className="relative w-36 rounded-2xl shadow-xl ring-1 ring-accent-gold/40"
                />
              </span>
              <span
                className="font-mincho text-sm text-foreground/85 text-center px-4"
                style={{ textShadow: "0 1px 6px rgba(255,250,240,0.95)" }}
              >
                {t("home.todayCard.hint")}
              </span>
              <span className="inline-flex items-center gap-1.5 px-7 py-3 rounded-full text-white text-sm font-bold shadow-lg bg-gradient-to-r from-accent-orange to-accent-gold">
                {t("home.todayCard.draw")} <span className="sparkle">✦</span>
              </span>
            </button>
          ) : todayCard ? (
            <div className="animate-[fadeIn_0.5s_ease] flex flex-col items-center gap-3 pt-3">
              <div
                className="relative w-40 rounded-2xl px-4 pt-5 pb-6 text-center shadow-xl"
                style={{
                  background:
                    "radial-gradient(120% 90% at 50% 34%, #ffffff 0%, #fffaf1 62%, #fdf1e0 100%)",
                  border: "2px solid rgba(201,154,46,0.6)",
                }}
              >
                <span className="absolute inset-1.5 rounded-xl border border-accent-gold/35 pointer-events-none" />
                <div
                  className="text-accent-gold text-base leading-none mb-1"
                  style={{ textShadow: "0 1px 5px rgba(201,154,46,0.4)" }}
                >
                  ✴
                </div>
                <div className="text-5xl mb-2">{todayCard.emoji}</div>
                <p className="font-mincho text-lg font-bold text-foreground leading-snug">
                  {todayCard.name}
                </p>
              </div>
              <p
                className="font-mincho text-sm text-foreground/85 text-center leading-relaxed px-2 max-w-xs"
                style={{ textShadow: "0 1px 6px rgba(255,250,240,0.9)" }}
              >
                {todayCard.message}
              </p>
              <div className="flex items-center gap-3 pt-0.5">
                <span className="text-[11px] text-foreground/60">
                  {t("home.todayCard.again")}
                </span>
                <Link
                  href="/oracle"
                  className="text-xs text-accent-orange font-bold"
                >
                  {t("home.todayCard.more")}
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* ラッキー情報（水彩イラストの4カード） */}
      {lucky && (
        <div
          className="animate-fade-up grid grid-cols-2 gap-3"
          style={{ animationDelay: "0.19s" }}
        >
          {/* ラッキーカラー */}
          <LuckyCard img="/home/lucky-color.webp" label={t("home.lucky.color")} tint={lucky.color.hex}>
            <span className="mb-1.5 inline-block">
              <LuckyGem hex={lucky.color.hex} size={46} />
            </span>
            <span
              className="font-mincho font-bold leading-none text-foreground whitespace-nowrap"
              style={{
                fontSize:
                  lucky.color.name.length >= 5
                    ? "28px"
                    : lucky.color.name.length >= 4
                      ? "34px"
                      : lucky.color.name.length >= 3
                        ? "42px"
                        : "54px",
                textShadow: "0 1px 3px rgba(255,255,255,0.9)",
              }}
            >
              {lucky.color.name}
            </span>
          </LuckyCard>

          {/* ラッキーナンバー */}
          <LuckyCard img="/home/lucky-number.webp" label={t("home.lucky.number")}>
            <span
              className="font-mincho font-bold leading-none"
              style={{
                fontSize: String(lucky.number).length >= 2 ? "54px" : "74px",
                backgroundImage: "linear-gradient(160deg, #f6cf6a, #c4902a 60%, #a9721c)",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                WebkitTextFillColor: "transparent",
                color: "transparent",
                filter: "drop-shadow(0 2px 3px rgba(120,70,15,0.4))",
              }}
            >
              {lucky.number}
            </span>
          </LuckyCard>

          {/* 吉方位 */}
          <LuckyCard img="/home/lucky-direction.webp" label={t("home.lucky.direction")}>
            <span
              className="font-mincho font-bold leading-none text-foreground whitespace-nowrap"
              style={{
                fontSize:
                  lucky.direction.length >= 3
                    ? "30px"
                    : lucky.direction.length >= 2
                      ? "44px"
                      : "62px",
                textShadow: "0 1px 3px rgba(255,255,255,0.9)",
              }}
            >
              {lucky.direction}
            </span>
          </LuckyCard>

          {/* 月齢 */}
          <LuckyCard img="/home/lucky-moon.webp" label={t("home.lucky.moon")}>
            <span
              className="leading-none mb-1"
              style={{
                fontSize: "50px",
                filter: "drop-shadow(0 0 10px rgba(255,241,205,0.9))",
              }}
            >
              {lucky.moonEmoji}
            </span>
            <span
              className="font-mincho font-bold leading-tight text-foreground text-center px-1"
              style={{ fontSize: "14px", textShadow: "0 1px 3px rgba(255,255,255,0.9)" }}
            >
              {lucky.moonPhase.split("（")[0]}
            </span>
          </LuckyCard>
        </div>
      )}

      {/* 月の満ち欠け・開運日（夜空のカード） */}
      {moon && (
        <section
          className="animate-fade-up relative overflow-hidden rounded-3xl shadow-md border border-[#2b2f57]"
          style={{ animationDelay: "0.22s" }}
        >
          <img
            src="/home/moon-sky.webp"
            alt=""
            aria-hidden
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover"
          />
          {/* 読みやすさの暗レイヤー */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "linear-gradient(180deg, rgba(18,20,46,0.30) 0%, rgba(18,20,46,0.05) 38%, rgba(18,20,46,0.48) 100%)",
            }}
          />
          <div className="relative z-10 p-5 space-y-4 text-[#f3f1ff]">
            {/* タイトル */}
            <div className="flex items-center justify-center gap-2 text-[#f4e3b2]">
              <span className="sparkle text-sm">✦</span>
              <span
                className="font-mincho text-base font-bold tracking-wide"
                style={{ textShadow: "0 1px 6px rgba(0,0,0,0.45)" }}
              >
                {t("home.moon.title")}
              </span>
              <span className="sparkle text-sm">✦</span>
            </div>

            {/* 次の新月・満月までのカウントダウン */}
            <div className="grid grid-cols-2 gap-3">
              {/* 新月（暗い月） */}
              <div className="flex flex-col items-center gap-2 text-center">
                <span
                  className="w-12 h-12 rounded-full"
                  style={{
                    background:
                      "radial-gradient(circle at 38% 34%, #3c4170, #171a38 72%)",
                    boxShadow:
                      "inset -3px -4px 7px rgba(0,0,0,0.55), 0 0 12px rgba(130,140,210,0.3)",
                  }}
                />
                <p
                  className="text-[12px] leading-snug text-[#e7e4ff]"
                  style={{ textShadow: "0 1px 5px rgba(0,0,0,0.5)" }}
                >
                  {renderCountdown(
                    moon.toNewMoon === 0
                      ? t("home.moon.todayNew")
                      : t("home.moon.toNew"),
                    moon.toNewMoon
                  )}
                </p>
              </div>
              {/* 満月（明るい月） */}
              <div className="flex flex-col items-center gap-2 text-center">
                <span
                  className="w-12 h-12 rounded-full"
                  style={{
                    background:
                      "radial-gradient(circle at 38% 34%, #fffbe9, #f4e0a6 68%, #d9b968 100%)",
                    boxShadow:
                      "0 0 16px 3px rgba(255,240,190,0.55), inset -2px -3px 6px rgba(150,110,40,0.35)",
                  }}
                />
                <p
                  className="text-[12px] leading-snug text-[#e7e4ff]"
                  style={{ textShadow: "0 1px 5px rgba(0,0,0,0.5)" }}
                >
                  {renderCountdown(
                    moon.toFullMoon === 0
                      ? t("home.moon.todayFull")
                      : t("home.moon.toFull"),
                    moon.toFullMoon
                  )}
                </p>
              </div>
            </div>

            {/* 今日の月と過ごし方の一言 */}
            <p
              className="text-center font-mincho text-sm leading-relaxed text-[#efe9ff]"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,0.5)" }}
            >
              {lang === "ko"
                ? `오늘은 ${moon.phaseName}. ${moonTagline(moon.moonAge, true)}`
                : `今日は${moon.phaseName.split("（")[0]}　${moonTagline(
                    moon.moonAge,
                    false
                  )}`}
            </p>

            {/* 今日の特別な日（開運日） */}
            {specialDays.length > 0 && (
              <div className="space-y-2 pt-1 border-t border-white/15">
                <p className="text-xs text-[#e7e4ff]/85 flex items-center gap-1 pt-1">
                  <span className="text-[#f4e3b2]">✦</span>
                  {t("home.special.today")}
                </p>
                {specialDays.map((s) => {
                  const isKaiun = s.key === "tensha" || s.key === "ichiryu";
                  return (
                    <div
                      key={s.key}
                      className="flex items-start gap-2.5 rounded-2xl p-3 border"
                      style={{
                        background: isKaiun
                          ? "rgba(244,227,178,0.16)"
                          : "rgba(255,255,255,0.08)",
                        borderColor: isKaiun
                          ? "rgba(244,227,178,0.4)"
                          : "rgba(255,255,255,0.16)",
                      }}
                    >
                      <span className="text-xl flex-shrink-0 leading-none mt-0.5">
                        {s.emoji}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#fbf6e9]">{s.label}</p>
                        <p className="text-[11px] text-[#d8d4f0] leading-relaxed mt-0.5">
                          {s.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {specialDays.some(
                  (s) => s.key === "ichiryu" || s.key === "tensha"
                ) && (
                  <p className="text-[10px] text-[#cfccea]/70 leading-relaxed">
                    {t("home.special.note")}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 今年のテーマ（数秘術） */}
      {numerology && (
        <section className="animate-fade-up bg-card-bg border border-card-border rounded-3xl p-5 shadow-sm space-y-2" style={{ animationDelay: "0.26s" }}>
          <div className="flex items-center gap-2 text-accent-gold text-sm">
            <span className="sparkle">✦</span>
            <span>{t("home.year.title")}</span>
          </div>
          <p className="font-mincho text-accent-orange font-bold text-lg">
            {t("home.year.personalYear")} {numerology.personalYear}：{numerology.personalYearMeaning.theme}
          </p>
          <p className="text-foreground/80 text-sm">
            {numerology.personalYearMeaning.advice}
          </p>
        </section>
      )}

      {/* 星よみ・今のあなた */}
      <Link
        href="/now"
        className="block bg-gradient-to-br from-accent-orange/10 to-accent-gold/10 border border-accent-orange/30 rounded-2xl p-4 shadow-sm hover:from-accent-orange/15 hover:to-accent-gold/15 transition-colors"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-accent-orange flex items-center gap-1.5">
              <span>✦</span> 星よみ・今のあなた
            </p>
            <p className="text-xs text-muted mt-0.5">
              運行中の星・逆行から「今」を物語で読み解く
            </p>
          </div>
          <span className="text-accent-orange text-xl">→</span>
        </div>
      </Link>

      {/* 来年のあなたの運勢（記事） */}
      <Link
        href="/next-year"
        className="block bg-gradient-to-br from-accent-orange/10 to-accent-gold/10 border border-accent-orange/30 rounded-2xl p-4 shadow-sm hover:from-accent-orange/15 hover:to-accent-gold/15 transition-colors"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-accent-orange flex items-center gap-1.5">
              <span>📖</span>{" "}
              {lang === "ko" ? "내년의 당신의 운세" : "来年のあなたの運勢"}
            </p>
            <p className="text-xs text-muted mt-0.5">
              {lang === "ko"
                ? "6가지 점술을 통합해 내년을 자세히 풀어낸 기사"
                : "6つの占術を統合して、来年を細かく読み解く記事"}
            </p>
          </div>
          <span className="text-accent-orange text-xl">→</span>
        </div>
      </Link>

      {/* 人物帳・運勢の照らし合わせ */}
      <Link
        href="/students"
        className="block bg-gradient-to-br from-violet-100/60 to-card-bg border border-violet-200 rounded-2xl p-4 shadow-sm hover:from-violet-100 transition-colors"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-accent-orange flex items-center gap-1.5">
              <span>✦</span>{" "}
              {lang === "ko" ? "인물첩·운세 비교" : "人物帳・運勢の照らし合わせ"}
            </p>
            <p className="text-xs text-muted mt-0.5">
              {lang === "ko"
                ? "가족·지인·봐준 사람을 등록하고 나와 운세를 비교"
                : "家族・知人・見てあげた人を登録して、自分と運勢を照らし合わせ"}
            </p>
          </div>
          <span className="text-accent-orange text-xl">→</span>
        </div>
      </Link>

      {/* 詳細へのリンク（ゴールド枠のピル） */}
      <Link
        href="/detail"
        className="block text-center font-mincho text-base font-bold tracking-wide text-accent-gold py-3.5 rounded-full border border-accent-gold/40 bg-gradient-to-r from-accent-gold/5 via-card-bg to-accent-gold/5 shadow-sm hover:from-accent-gold/10 hover:to-accent-gold/10 transition-colors"
      >
        {t("home.seeDetails")}
      </Link>

      {/* アストロカートグラフィー（注目の新機能） */}
      <Link
        href="/astro"
        className="animate-fade-up group relative overflow-hidden flex items-center gap-3.5 rounded-2xl border border-accent-gold/30 p-3.5 shadow-sm transition-transform active:scale-[0.99]"
        style={{
          background:
            "linear-gradient(135deg, rgba(91,143,214,0.14), rgba(232,130,12,0.10), rgba(255,255,255,0.6))",
          animationDelay: "0.28s",
        }}
      >
        <span className="flex-shrink-0 w-14 h-14 rounded-2xl bg-white/70 flex items-center justify-center text-3xl shadow-inner">
          🌍
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="font-mincho text-base font-bold text-foreground">{t("astro.brand")}</p>
            <span className="text-[9px] bg-accent-orange text-white px-1.5 py-0.5 rounded-full">{t("common.new")}</span>
          </div>
          <p className="text-[11px] text-muted mt-0.5">{t("home.astro.subtitle")}</p>
        </div>
        <span className="text-accent-gold/60 text-2xl mr-1 transition-transform group-hover:translate-x-0.5">
          ›
        </span>
      </Link>

      {/* 人生の棚卸し（注目の新機能） */}
      <Link
        href="/life"
        className="animate-fade-up group relative overflow-hidden flex items-center gap-3.5 rounded-2xl border border-accent-gold/30 p-3.5 shadow-sm transition-transform active:scale-[0.99]"
        style={{
          background:
            "linear-gradient(135deg, rgba(196,148,42,0.14), rgba(232,130,12,0.10), rgba(255,255,255,0.6))",
          animationDelay: "0.29s",
        }}
      >
        <span className="flex-shrink-0 w-14 h-14 rounded-2xl bg-white/70 flex items-center justify-center text-3xl shadow-inner">
          📜
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="font-mincho text-base font-bold text-foreground">{t("home.life.title")}</p>
            <span className="text-[9px] bg-accent-orange text-white px-1.5 py-0.5 rounded-full">{t("common.new")}</span>
          </div>
          <p className="text-[11px] text-muted mt-0.5">{t("home.life.subtitle")}</p>
        </div>
        <span className="text-accent-gold/60 text-2xl mr-1 transition-transform group-hover:translate-x-0.5">
          ›
        </span>
      </Link>

      {/* わたしの取扱説明書（注目の新機能） */}
      <Link
        href="/manual"
        className="animate-fade-up group relative overflow-hidden flex items-center gap-3.5 rounded-2xl border border-accent-gold/30 p-3.5 shadow-sm transition-transform active:scale-[0.99]"
        style={{
          background:
            "linear-gradient(135deg, rgba(232,130,12,0.12), rgba(196,148,42,0.12), rgba(255,255,255,0.6))",
          animationDelay: "0.3s",
        }}
      >
        <span className="flex-shrink-0 w-14 h-14 rounded-2xl bg-white/70 flex items-center justify-center text-3xl shadow-inner">
          📖
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="font-mincho text-base font-bold text-foreground">{t("home.manual.title")}</p>
            <span className="text-[9px] bg-accent-orange text-white px-1.5 py-0.5 rounded-full">{t("common.new")}</span>
          </div>
          <p className="text-[11px] text-muted mt-0.5">{t("home.manual.subtitle")}</p>
        </div>
        <span className="text-accent-gold/60 text-2xl mr-1 transition-transform group-hover:translate-x-0.5">
          ›
        </span>
      </Link>

      {/* 有料版メニュー（商品が増えても入口は1つ。中で商品を並べる） */}
      <Link
        href="/premium"
        className="animate-fade-up group relative overflow-hidden flex items-center gap-3.5 rounded-2xl border border-accent-gold/50 p-3.5 shadow-sm transition-transform active:scale-[0.99]"
        style={{
          background:
            "linear-gradient(135deg, rgba(196,148,42,0.22), rgba(232,130,12,0.14), rgba(255,255,255,0.65))",
          animationDelay: "0.31s",
        }}
      >
        <span className="flex-shrink-0 w-14 h-14 rounded-2xl bg-white/70 flex items-center justify-center text-3xl shadow-inner">
          ✨
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="font-mincho text-base font-bold text-foreground">
              {lang === "ko" ? "유료판" : "有料版"}
            </p>
            <span className="text-[9px] tracking-[0.12em] border border-accent-gold text-accent-gold px-1.5 py-0.5 rounded-full">
              {lang === "ko" ? "1회 결제" : "買い切り"}
            </span>
          </div>
          <p className="text-[11px] text-muted mt-0.5 leading-relaxed">
            {lang === "ko"
              ? "나만의 사용설명서 PREMIUM · 전 20페이지 · 3,300엔"
              : "わたしの取扱説明書 PREMIUM・全20ページ・3,300円"}
          </p>
        </div>
        <span className="text-accent-gold/60 text-2xl mr-1 transition-transform group-hover:translate-x-0.5">
          ›
        </span>
      </Link>

      {/* 機能メニュー（水彩アイコン） */}
      <div className="space-y-2.5">
        {MENU_ITEMS.map((m, i) => (
          <Link
            key={m.href}
            href={m.href}
            className="animate-fade-up group flex items-center gap-3.5 rounded-2xl border border-card-border p-2.5 shadow-sm transition-transform active:scale-[0.99]"
            style={{ background: m.bg, animationDelay: `${0.3 + i * 0.05}s` }}
          >
            <img
              src={m.icon}
              alt=""
              width={64}
              height={64}
              className="w-16 h-16 rounded-xl object-cover flex-shrink-0 shadow-sm"
            />
            <div className="flex-1 min-w-0">
              <p className="font-mincho text-base font-bold text-foreground">{t(m.titleKey)}</p>
              <p className="text-[11px] text-muted mt-0.5">{t(m.subtitleKey)}</p>
            </div>
            <span className="text-accent-gold/60 text-2xl mr-1 transition-transform group-hover:translate-x-0.5">
              ›
            </span>
          </Link>
        ))}
      </div>

      {/* 免責事項 */}
      <div className="text-center text-xs text-muted/60 px-4 space-y-1">
        <p>{t("common.disclaimer")}</p>
        <p>
          <Link href="/guide" className="underline hover:text-accent-orange">
            {t("home.footer.guide")}
          </Link>
          <span className="mx-2">/</span>
          <Link href="/terms" className="underline hover:text-accent-orange">
            {t("home.footer.terms")}
          </Link>
          <span className="mx-2">/</span>
          <Link href="/privacy" className="underline hover:text-accent-orange">
            {t("home.footer.privacy")}
          </Link>
        </p>
      </div>
    </div>
  );
}
