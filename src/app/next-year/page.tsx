"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadProfile, loadHouseSystem } from "@/lib/storage";
import { buildYearlyReading, type YearlyReadingResult } from "@/lib/divination";

const LAYER_COLOR: Record<string, string> = {
  soul: "#8b5cf6",
  timing: "#10b981",
  talent: "#f59e0b",
  astro: "#6366f1",
};

function energyColor(v: number): string {
  return v >= 75 ? "#f97316" : v >= 50 ? "#eab308" : "#a0917b";
}

export default function NextYearPage() {
  const router = useRouter();
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const [profile, setProfile] = useState<{
    birthDate: string;
    birthTime?: string;
    birthPlace?: string;
    birthLat?: number;
    birthLng?: number;
    name?: string;
  } | null>(null);
  const [houseSystem, setHouseSystem] = useState<"placidus" | "wholesign">(
    "placidus"
  );
  const [targetYear, setTargetYear] = useState<number>(currentYear + 1);

  useEffect(() => {
    const p = loadProfile();
    if (!p) {
      router.push("/profile");
      return;
    }
    setProfile({
      birthDate: p.birthDate,
      birthTime: p.birthTime,
      birthPlace: p.birthPlace,
      birthLat: p.birthLat,
      birthLng: p.birthLng,
      name: p.name,
    });
    setHouseSystem(loadHouseSystem());
  }, [router]);

  const reading: YearlyReadingResult | null = useMemo(() => {
    if (!profile) return null;
    try {
      return buildYearlyReading(profile, targetYear, houseSystem);
    } catch {
      return null;
    }
  }, [profile, targetYear, houseSystem]);

  if (!reading) {
    return <p className="text-muted text-center py-10">星を読み込み中...</p>;
  }

  const isNext = targetYear === currentYear + 1;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-accent-orange flex items-center gap-2">
          <span className="text-accent-gold">✦</span>
          {isNext ? "来年" : `${targetYear}年`}のあなたの運勢
        </h2>
        <p className="text-xs text-muted mt-1">
          {reading.name}
          {reading.name !== "あなた" ? "さんの" : "の"}
          {targetYear}年を、6つの占術すべてから読み解いた物語です
        </p>
      </div>

      {/* 今年・来年切替 */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setTargetYear(currentYear)}
          className={`py-2.5 rounded-2xl border text-sm transition-all ${
            targetYear === currentYear
              ? "bg-accent-orange text-white border-accent-orange shadow-md"
              : "bg-card-bg border-card-border text-muted hover:text-accent-orange"
          }`}
        >
          今年 {currentYear}年
        </button>
        <button
          onClick={() => setTargetYear(currentYear + 1)}
          className={`py-2.5 rounded-2xl border text-sm transition-all ${
            isNext
              ? "bg-accent-orange text-white border-accent-orange shadow-md"
              : "bg-card-bg border-card-border text-muted hover:text-accent-orange"
          }`}
        >
          来年 {currentYear + 1}年
        </button>
      </div>

      {/* 表紙：キャッチ＋総合エネルギー */}
      <section className="bg-gradient-to-br from-accent-orange/10 to-accent-gold/10 border border-accent-orange/30 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="text-center space-y-1">
          <div className="text-4xl">{reading.seasonIcon}</div>
          <p className="text-lg font-bold text-accent-orange">
            {reading.seasonName}
          </p>
          {reading.isTenchuYear && (
            <span className="inline-block text-[11px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
              算命学：整える年
            </span>
          )}
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-muted">{targetYear}年の総合エネルギー</span>
            <span className="text-2xl font-bold text-accent-orange">
              {reading.energy}
              <span className="text-xs text-muted ml-0.5">/100</span>
            </span>
          </div>
          <div className="w-full bg-background rounded-full h-2.5">
            <div
              className="h-2.5 rounded-full transition-all duration-500"
              style={{
                width: `${reading.energy}%`,
                backgroundColor: energyColor(reading.energy),
              }}
            />
          </div>
        </div>
        <div className="space-y-2 pt-1">
          {reading.intro.map((p, i) => (
            <p key={i} className="text-sm text-foreground/85 leading-relaxed">
              {p}
            </p>
          ))}
        </div>
      </section>

      {/* 各レイヤーの読み解き */}
      {reading.sections.map((s) => {
        const color = LAYER_COLOR[s.key] ?? "#f59e0b";
        return (
          <section
            key={s.key}
            className="bg-card-bg border border-card-border rounded-2xl shadow-sm overflow-hidden"
          >
            <div
              className="px-4 py-2.5"
              style={{
                backgroundColor: `${color}12`,
                borderBottom: `1px solid ${color}30`,
              }}
            >
              <div className="flex items-center gap-2">
                <span className="text-lg" style={{ color }}>
                  {s.icon}
                </span>
                <div>
                  <p className="text-[11px] text-muted leading-tight">
                    {s.layerLabel}
                  </p>
                  <p className="text-sm font-bold text-foreground leading-tight">
                    {s.heading}
                  </p>
                </div>
              </div>
              {s.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {s.tags.map((t, i) => (
                    <span
                      key={i}
                      className="text-[10px] px-2 py-0.5 rounded-full"
                      style={{
                        color,
                        backgroundColor: `${color}14`,
                        border: `1px solid ${color}33`,
                      }}
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="p-4 space-y-2.5">
              {s.paragraphs.map((p, i) => (
                <p
                  key={i}
                  className="text-sm text-foreground/85 leading-relaxed"
                >
                  {p}
                </p>
              ))}
            </div>
          </section>
        );
      })}

      {/* 一年の流れ */}
      <section className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
          <span>◈</span> {targetYear}年・一年の流れ
        </h3>
        <div className="flex items-end gap-1 h-20">
          {reading.flow.monthly.map((w, idx) => {
            const m = idx + 1;
            const isPeak = m === reading.flow.peakMonth;
            const isBottom = m === reading.flow.bottomMonth;
            return (
              <div key={m} className="flex-1 flex flex-col items-center gap-0.5">
                <div
                  className="w-full rounded-t transition-all"
                  style={{
                    height: `${Math.max(w, 8)}%`,
                    backgroundColor: isPeak
                      ? "#f97316"
                      : isBottom
                      ? "#a0917b"
                      : w >= 60
                      ? "#eab308"
                      : "#a0917b80",
                  }}
                />
                <span
                  className={`text-[9px] ${
                    isPeak ? "text-accent-orange font-bold" : "text-muted"
                  }`}
                >
                  {m}
                </span>
              </div>
            );
          })}
        </div>
        <div className="space-y-2.5">
          {reading.flow.paragraphs.map((p, i) => (
            <p key={i} className="text-sm text-foreground/85 leading-relaxed">
              {p}
            </p>
          ))}
        </div>
        <Link
          href="/monthly"
          className="block text-center text-xs text-accent-gold hover:text-accent-orange transition-colors pt-1"
        >
          月ごとの詳細を見る →
        </Link>
      </section>

      {/* 結び */}
      <section className="bg-card-bg border border-accent-gold/30 rounded-2xl p-5 shadow-sm space-y-2">
        <div className="flex items-center gap-2 text-accent-gold text-sm">
          <span>✦</span>
          <span>{targetYear}年のあなたへ</span>
        </div>
        {reading.closing.map((p, i) => (
          <p key={i} className="text-sm text-foreground/85 leading-relaxed">
            {p}
          </p>
        ))}
      </section>

      {/* 有料版（来年の取扱説明書）への導線 */}
      <Link
        href="/next-year/pro"
        className="block bg-gradient-to-br from-accent-gold/15 to-accent-orange/10 border border-accent-gold/40 rounded-2xl p-4 shadow-sm hover:border-accent-gold/70 transition-colors"
      >
        <p className="text-sm font-bold text-accent-orange flex items-center gap-1.5">
          <span>📖</span> もっと詳しい「{currentYear}年の取扱説明書」へ
        </p>
        <p className="text-xs text-muted mt-1 leading-relaxed">
          12ヶ月それぞれの過ごし方、テーマ別（仕事・お金・人間関係・健康）の深掘り、今年のラッキー早見表・開運日カレンダーまで——あなた専用の“一年の地図”。単品¥980、PREMIUM購入者は無料で読めます。
        </p>
        <span className="inline-block mt-2 text-xs text-accent-gold font-medium">
          くわしく見る →
        </span>
      </Link>

      {/* 導線 */}
      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/yearly"
          className="block text-center py-3 bg-card-bg border border-card-border rounded-2xl shadow-sm text-accent-orange text-sm font-medium hover:bg-accent-orange/5 transition-colors"
        >
          年の運勢（データ）→
        </Link>
        <Link
          href="/graph"
          className="block text-center py-3 bg-card-bg border border-card-border rounded-2xl shadow-sm text-accent-orange text-sm font-medium hover:bg-accent-orange/5 transition-colors"
        >
          運勢グラフを見る →
        </Link>
      </div>

      <p className="text-center text-xs text-muted/60 px-4">
        ※ 本サービスの結果は自己理解のための参考情報です。人生の重要な判断はご自身の責任で行ってください。
      </p>
    </div>
  );
}
