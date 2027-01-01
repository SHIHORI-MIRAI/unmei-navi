"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadProfile } from "@/lib/storage";
import {
  calcPersonalYear,
  getYearWave,
  getPersonalYearMeaning,
} from "@/lib/divination/numerology";
import {
  getNineStarWave,
  getNineStarPositionName,
  calcNineStar,
} from "@/lib/divination/nine-star";
import {
  getMayanYearWave,
  getMayanYearLabel,
  calcYearlyMayan,
} from "@/lib/divination/mayan";
import { getFourPillarsWave } from "@/lib/divination/four-pillars";
import { useI18n } from "@/lib/i18n/provider";
import type { DictKey, Lang } from "@/lib/i18n/dict";
import {
  mayanSealName,
  mayanSealKeyword,
  mayanToneName,
  mayanToneKeyword,
} from "@/lib/i18n/fortune-terms";
import { getAstrologyYearInfo } from "@/lib/divination/astrology";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from "chart.js";
import { Line } from "react-chartjs-2";
import UsageHelp from "@/components/UsageHelp";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

const YEAR_RANGE = 6; // 前後6年（計13年分）

/** グラフ凡例（キー・色・名前キー・説明キー・バッジ内アイコン）。overall 以外はタップで表示切替。 */
const SERIES_LEGEND: {
  key: string;
  nameKey: DictKey;
  descKey: DictKey;
  color: string;
  icon: string;
}[] = [
  { key: "overall", nameKey: "graph.series.overall", descKey: "graph.seriesDesc.overall", color: "#f97316", icon: "★" },
  { key: "numerology", nameKey: "graph.series.numerology", descKey: "graph.seriesDesc.numerology", color: "#8b5cf6", icon: "✦" },
  { key: "mayan", nameKey: "graph.series.mayan", descKey: "graph.seriesDesc.mayan", color: "#e11d48", icon: "◆" },
  { key: "ninestar", nameKey: "graph.series.ninestar", descKey: "graph.seriesDesc.ninestar", color: "#10b981", icon: "✿" },
  { key: "fourpillars", nameKey: "graph.series.fourpillars", descKey: "graph.seriesDesc.fourpillars", color: "#06b6d4", icon: "▲" },
  { key: "astrology", nameKey: "graph.series.astrology", descKey: "graph.seriesDesc.astrology", color: "#f59e0b", icon: "✵" },
];

interface YearDetail {
  year: number;
  numerology: { personalYear: number; wave: number; theme: string; advice: string; caution: string };
  mayan: { label: string; wave: number; sealName: string; keyword: string; toneName: string; toneKeyword: string };
  nineStar: { positionName: string; wave: number; theme: string; advice: string; caution: string };
  fourPillars: { wave: number };
  astrology: { wave: number; jupiterSign: string; theme: string; advice: string };
  average: number;
}

export default function GraphPage() {
  const router = useRouter();
  const { t, lang } = useI18n();
  const [yearDetails, setYearDetails] = useState<YearDetail[]>([]);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [, setBirthDate] = useState<string>("");
  // 既定は「総合」だけ表示。各占術は凡例タップで重ねる（スパゲッティ化を防ぐ）。
  const [shownSeries, setShownSeries] = useState<Record<string, boolean>>({});
  const toggleSeries = useCallback(
    (key: string) => setShownSeries((p) => ({ ...p, [key]: !p[key] })),
    []
  );

  useEffect(() => {
    const profile = loadProfile();
    if (!profile) {
      router.push("/profile");
      return;
    }
    setBirthDate(profile.birthDate);
    const currentYear = new Date().getFullYear();
    const details: YearDetail[] = [];

    for (let y = currentYear - YEAR_RANGE; y <= currentYear + YEAR_RANGE; y++) {
      const py = calcPersonalYear(profile.birthDate, y);
      const pyMeaning = getPersonalYearMeaning(py, lang);
      const nWave = getYearWave(py);

      const mWave = getMayanYearWave(profile.birthDate, y);
      const mResult = calcYearlyMayan(profile.birthDate, y);
      const mLabel = getMayanYearLabel(profile.birthDate, y, lang);

      const nsWave = getNineStarWave(profile.birthDate, y);
      const nsResult = calcNineStar(profile.birthDate, y, lang);

      const fpWave = getFourPillarsWave(profile.birthDate, y);

      const astroInfo = getAstrologyYearInfo(profile.birthDate, y);

      const avg = Math.round((nWave + mWave + nsWave + fpWave + astroInfo.wave) / 5);

      details.push({
        year: y,
        numerology: {
          personalYear: py,
          wave: nWave,
          theme: pyMeaning.theme,
          advice: pyMeaning.advice,
          caution: pyMeaning.caution,
        },
        mayan: {
          label: mLabel,
          wave: mWave,
          sealName: mayanSealName(mResult.solarSeal.name, lang),
          keyword: mayanSealKeyword(mResult.solarSeal.keyword, lang),
          toneName: mayanToneName(mResult.galacticTone.name, lang),
          toneKeyword: mayanToneKeyword(mResult.galacticTone.keyword, lang),
        },
        nineStar: {
          positionName: getNineStarPositionName(profile.birthDate, y, lang),
          wave: nsWave,
          theme: nsResult.yearPosition.theme,
          advice: nsResult.yearPosition.advice,
          caution: nsResult.yearPosition.caution,
        },
        fourPillars: { wave: fpWave },
        astrology: {
          wave: astroInfo.wave,
          jupiterSign: astroInfo.jupiterSign,
          theme: astroInfo.theme,
          advice: astroInfo.advice,
        },
        average: avg,
      });
    }
    setYearDetails(details);
  }, [router, lang]);

  const selected = yearDetails.find((d) => d.year === selectedYear);
  const currentYear = new Date().getFullYear();

  const handleChartClick = useCallback(
    (_event: unknown, elements: { index: number }[]) => {
      if (elements.length > 0 && yearDetails[elements[0].index]) {
        setSelectedYear(yearDetails[elements[0].index].year);
      }
    },
    [yearDetails]
  );

  if (yearDetails.length === 0) {
    return <p className="text-muted text-center py-10">{t("astro.loading")}</p>;
  }

  // 補助線（占術別）の共通設定：細く・点は選択年だけ・既定は非表示（凡例タップで重ねる）
  const subLine = (key: string, color: string) => ({
    borderColor: color,
    borderWidth: 2,
    borderDash: [5, 4],
    pointRadius: yearDetails.map((d) => (d.year === selectedYear ? 5 : 0)),
    pointHoverRadius: 5,
    pointBackgroundColor: color,
    pointBorderColor: "#ffffff",
    pointBorderWidth: 1.5,
    tension: 0.35,
    fill: false,
    hidden: !shownSeries[key],
  });

  const chartData = {
    labels: yearDetails.map((d) => `${d.year}`),
    datasets: [
      {
        label: t("graph.series.overall"),
        data: yearDetails.map((d) => d.average),
        borderColor: "#f4d58a",
        backgroundColor: "rgba(246, 213, 138, 0.16)",
        borderWidth: 3.5,
        pointRadius: yearDetails.map((d) => (d.year === selectedYear ? 9 : d.year === currentYear ? 8 : 5)),
        pointHoverRadius: 10,
        pointBackgroundColor: yearDetails.map((d) =>
          d.year === currentYear ? "#ffe6a3" : "#f4d58a"
        ),
        pointBorderColor: "#ffffff",
        pointBorderWidth: 2.5,
        fill: true,
        tension: 0.35,
        order: 0,
      },
      { label: t("graph.series.numerology"), data: yearDetails.map((d) => d.numerology.wave), ...subLine("numerology", "#8b5cf6"), order: 1 },
      { label: t("graph.series.mayan"), data: yearDetails.map((d) => d.mayan.wave), ...subLine("mayan", "#e11d48"), order: 2 },
      { label: t("graph.series.ninestar"), data: yearDetails.map((d) => d.nineStar.wave), ...subLine("ninestar", "#10b981"), order: 3 },
      { label: t("graph.series.fourpillars"), data: yearDetails.map((d) => d.fourPillars.wave), ...subLine("fourpillars", "#06b6d4"), order: 4 },
      { label: t("graph.series.astrology"), data: yearDetails.map((d) => d.astrology.wave), ...subLine("astrology", "#f59e0b"), order: 5 },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    onClick: handleChartClick,
    scales: {
      y: {
        min: 0,
        max: 100,
        ticks: {
          stepSize: 25,
          color: "#cbc8ee",
          font: { size: 10 },
        },
        grid: { color: "rgba(255, 255, 255, 0.14)" },
      },
      x: {
        ticks: {
          color: "#cbc8ee",
          font: {
            size: 10,
            weight: "bold" as const,
          },
          callback: function (_value: unknown, index: number) {
            const y = yearDetails[index]?.year;
            return y === currentYear ? `★${y}` : `${y}`;
          },
        },
        grid: { display: false },
      },
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        backgroundColor: "rgba(45, 35, 25, 0.9)",
        titleFont: { size: 12 },
        bodyFont: { size: 11 },
        callbacks: {
          title: (items: { dataIndex: number }[]) => {
            const d = yearDetails[items[0].dataIndex];
            if (!d) return "";
            return lang === "ko" ? `${d.year}년` : `${d.year}年`;
          },
        },
      },
    },
  };

  // 今年の総合ポイントの背後にやわらかい光を描くプラグイン
  const currentYearIndex = yearDetails.findIndex((d) => d.year === currentYear);
  const glowPlugin = {
    id: "currentYearGlow",
    beforeDatasetsDraw(chart: {
      ctx: CanvasRenderingContext2D;
      getDatasetMeta: (i: number) => { data: { x: number; y: number }[] };
    }) {
      if (currentYearIndex < 0) return;
      const pt = chart.getDatasetMeta(0).data[currentYearIndex];
      if (!pt) return;
      const { ctx } = chart;
      ctx.save();
      const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, 24);
      grad.addColorStop(0, "rgba(245, 158, 11, 0.55)");
      grad.addColorStop(0.6, "rgba(245, 158, 11, 0.22)");
      grad.addColorStop(1, "rgba(245, 158, 11, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
  };

  return (
    <>
      {/* シルクの背景（運勢ページ全体に敷く） */}
      <div aria-hidden className="fixed inset-0 z-0 pointer-events-none">
        <img src="/graph/silk-bg.webp" alt="" className="w-full h-full object-cover" />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(253,246,238,0.60) 0%, rgba(253,246,238,0.46) 42%, rgba(253,246,238,0.66) 100%)",
          }}
        />
      </div>
      <div className="relative z-10 space-y-4">
      <div className="space-y-2.5">
        <div className="flex items-center justify-center gap-3">
          <span className="h-px w-8 bg-gradient-to-r from-transparent to-accent-gold/60" />
          <span className="text-accent-gold text-sm">✦</span>
          <h2 className="font-mincho text-2xl font-bold text-accent-orange tracking-wide">
            {t("graph.title")}
          </h2>
          <span className="text-accent-gold text-sm">✦</span>
          <span className="h-px w-8 bg-gradient-to-l from-transparent to-accent-gold/60" />
        </div>
        <div className="flex justify-center">
          <div className="flex items-center gap-2 text-xs rounded-full border border-accent-gold/40 bg-card-bg/80 px-3.5 py-1.5 shadow-sm">
            <Link href="/yearly" className="text-accent-gold font-medium hover:text-accent-orange transition-colors">
              {t("graph.yearlyLink")}
            </Link>
            <span className="text-accent-gold/40">/</span>
            <Link href="/monthly" className="text-accent-gold font-medium hover:text-accent-orange transition-colors">
              {t("graph.monthlyLink")}
            </Link>
          </div>
        </div>
      </div>

      <UsageHelp
        storageKey="usage-help-graph"
        title={t("graph.help.title")}
        steps={[
          t("graph.help.step1"),
          t("graph.help.step2"),
          t("graph.help.step3"),
          t("graph.help.step4"),
        ]}
      />

      {/* グラフ（夜空のカード） */}
      <div className="relative overflow-hidden rounded-3xl border border-[#2b2f57] shadow-md">
        <img
          src="/home/moon-sky.webp"
          alt=""
          aria-hidden
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "linear-gradient(180deg, rgba(18,20,46,0.42) 0%, rgba(18,20,46,0.22) 45%, rgba(18,20,46,0.5) 100%)",
          }}
        />
        <div className="relative z-10 p-4">
          <div className="flex items-center justify-between mb-1.5">
            <span
              className="font-mincho text-lg font-bold text-[#f4f1ff]"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,0.5)" }}
            >
              {lang === "ko" ? "종합운" : "総合運"}
            </span>
            <span
              className="text-sm font-bold text-[#f4e3b2] flex items-center gap-1"
              style={{ textShadow: "0 1px 6px rgba(0,0,0,0.5)" }}
            >
              <span className="text-xs">★</span>
              {lang === "ko" ? `올해 ${currentYear}년` : `今年 ${currentYear}年`}
            </span>
          </div>
          <div style={{ height: "248px" }}>
            <Line data={chartData} options={chartOptions} plugins={[glowPlugin]} />
          </div>
          <p
            className="text-center text-xs text-[#e7e4ff] mt-2.5 flex items-center justify-center gap-1.5"
            style={{ textShadow: "0 1px 5px rgba(0,0,0,0.5)" }}
          >
            <span className="text-[#f4e3b2]">✦</span>
            {lang === "ko" ? "연도를 탭하여 자세히 보기" : "年をタップして詳細を見る"}
            <span className="text-[#f4e3b2]">✦</span>
          </p>
        </div>
      </div>

      {/* 占術を重ねて見る（水彩のトグル） */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-center gap-3 pt-1">
          <span className="h-px w-8 bg-gradient-to-r from-transparent to-accent-gold/60" />
          <span className="text-accent-gold text-sm">✦</span>
          <h3 className="font-mincho text-base font-bold text-foreground tracking-wide">
            {lang === "ko" ? "점술을 겹쳐 보기" : "占術を重ねて見る"}
          </h3>
          <span className="text-accent-gold text-sm">✦</span>
          <span className="h-px w-8 bg-gradient-to-l from-transparent to-accent-gold/60" />
        </div>
        <p className="text-center text-[11px] text-muted leading-relaxed px-4">
          {t("graph.legendToggleHint")}
        </p>
        <div className="space-y-2">
          {SERIES_LEGEND.map((s, i) => {
            const isOverall = s.key === "overall";
            return (
              <SeriesToggleRow
                key={s.key}
                img={`/graph/${s.key}.webp`}
                name={t(s.nameKey)}
                on={isOverall ? true : !!shownSeries[s.key]}
                interactive={!isOverall}
                onToggle={() => !isOverall && toggleSeries(s.key)}
                delay={`${0.04 * i}s`}
              />
            );
          })}
        </div>
      </div>

      {/* 選択年の時期ガイド */}
      {selected && (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
            <span>◈</span> {t("graph.periodGuide", { year: selected.year })}
            {selected.year === currentYear && (
              <span className="ml-1 text-xs bg-accent-orange/20 text-accent-orange px-2 py-0.5 rounded-full">{t("graph.thisYear")}</span>
            )}
          </h3>

          {/* 総合エネルギー */}
          <div className="bg-white/95 border border-[#ead9b0] rounded-[20px] p-5 shadow-[0_3px_14px_rgba(180,150,70,0.12)]">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-base font-bold text-foreground">{t("graph.totalEnergy")}</span>
              <span className="text-3xl font-bold text-[#c4942a] leading-none">{selected.average}<span className="text-sm text-muted font-medium ml-0.5">/100</span></span>
            </div>
            <div className="w-full rounded-full h-2.5" style={{ backgroundColor: "#f0e6d2" }}>
              <div
                className="h-2.5 rounded-full transition-all duration-500"
                style={{
                  width: `${selected.average}%`,
                  background: "linear-gradient(90deg, #e6c56a 0%, #c4942a 55%, #b9832a 100%)",
                  boxShadow: "0 1px 3px rgba(196,148,42,0.45)",
                }}
              />
            </div>
            <p className="text-xs text-muted mt-2">
              {selected.average >= 80
                ? t("graph.energy.high")
                : selected.average >= 60
                ? t("graph.energy.stable")
                : selected.average >= 40
                ? t("graph.energy.build")
                : t("graph.energy.charge")}
            </p>
          </div>

          {/* 数秘術 */}
          <GuideCard
            title={t("graph.series.numerology")}
            subtitle={`${t("home.year.personalYear")} ${selected.numerology.personalYear}`}
            wave={selected.numerology.wave}
            color="#8b5cf6"
            theme={selected.numerology.theme}
            advice={selected.numerology.advice}
            caution={selected.numerology.caution}
          />

          {/* マヤ暦 */}
          <div className="bg-white/95 border border-[#ead9b0] rounded-[20px] p-4 shadow-[0_3px_14px_rgba(180,150,70,0.12)] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GemDot color="#e11d48" />
                <span className="text-base font-bold text-foreground">{t("graph.series.mayan")}</span>
              </div>
              <span className="text-2xl font-bold leading-none" style={{ color: "#e11d48" }}>{selected.mayan.wave}<span className="text-xs text-muted font-medium">/100</span></span>
            </div>
            <p className="text-xs text-muted">{selected.mayan.label}</p>
            <p className="text-sm text-foreground/80">
              {t("graph.mayanThemeSeal", { year: selected.year, seal: selected.mayan.sealName, keyword: selected.mayan.keyword })}
            </p>
            <p className="text-xs text-accent-gold">
              {t("graph.mayanTone", { tone: selected.mayan.toneName, keyword: selected.mayan.toneKeyword })}
            </p>
          </div>

          {/* 九星気学 */}
          <GuideCard
            title={t("graph.series.ninestar")}
            subtitle={selected.nineStar.positionName}
            wave={selected.nineStar.wave}
            color="#10b981"
            theme={selected.nineStar.theme}
            advice={selected.nineStar.advice}
            caution={selected.nineStar.caution}
          />

          {/* 西洋占星術 */}
          <div className="bg-white/95 border border-[#ead9b0] rounded-[20px] p-4 shadow-[0_3px_14px_rgba(180,150,70,0.12)] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GemDot color="#f59e0b" />
                <span className="text-base font-bold text-foreground">西洋占星術</span>
              </div>
              <span className="text-2xl font-bold leading-none" style={{ color: "#f59e0b" }}>
                {selected.astrology.wave}
                <span className="text-xs text-muted font-medium">/100</span>
              </span>
            </div>
            <p className="text-xs text-muted">木星が{selected.astrology.jupiterSign}を運行</p>
            <p className="text-sm text-foreground/80">{selected.astrology.theme}</p>
            <p className="text-xs text-accent-gold">▸ {selected.astrology.advice}</p>
          </div>

          {/* 月ごとの運勢への導線 */}
          <Link
            href="/monthly"
            className="block bg-accent-orange/10 hover:bg-accent-orange/15 border border-accent-orange/30 rounded-2xl p-4 shadow-sm transition-colors"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-accent-orange">
                  {t("graph.monthlyCta", { year: selected.year })}
                </p>
                <p className="text-xs text-muted mt-0.5">
                  {t("graph.monthlySub")}
                </p>
              </div>
              <span className="text-accent-orange text-xl">→</span>
            </div>
          </Link>
        </div>
      )}

      <p className="text-center text-xs text-muted/60 px-4">
        {t("common.disclaimer")}
      </p>
      </div>
    </>
  );
}

/** 占術ごとの水彩バナー＋トグル。見本の「占術を重ねて見る」の行。 */
function SeriesToggleRow({
  img,
  name,
  on,
  interactive,
  onToggle,
  delay,
}: {
  img: string;
  name: string;
  on: boolean;
  interactive: boolean;
  onToggle: () => void;
  delay?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      disabled={!interactive}
      className="animate-fade-up relative w-full h-[74px] rounded-2xl overflow-hidden border border-accent-gold/35 shadow-sm text-left transition-transform active:scale-[0.99] disabled:active:scale-100"
      style={{ animationDelay: delay }}
    >
      <img
        src={img}
        alt=""
        aria-hidden
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover"
      />
      {/* 右側を明るくして文字・トグルを読みやすく */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(90deg, rgba(255,251,245,0) 32%, rgba(255,251,245,0.62) 58%, rgba(255,251,245,0.35) 100%)",
        }}
      />
      <span
        className="absolute left-[39%] top-1/2 -translate-y-1/2 font-mincho text-xl font-bold text-foreground"
        style={{ textShadow: "0 1px 4px rgba(255,255,255,0.9)" }}
      >
        {name}
      </span>
      {/* iOS風トグル */}
      <span
        className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-7 rounded-full transition-colors"
        style={{
          background: on
            ? "linear-gradient(135deg, #f5a623, #e8820c)"
            : "rgba(120,110,95,0.35)",
          boxShadow: on
            ? "0 1px 4px rgba(232,130,12,0.45)"
            : "inset 0 1px 2px rgba(0,0,0,0.15)",
        }}
      >
        <span
          className="absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all"
          style={{ left: on ? "24px" : "4px" }}
        />
      </span>
    </button>
  );
}

/** つやのある宝石ドット（占術の色を宝石風に表示） */
function GemDot({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className="inline-block w-3.5 h-3.5 rounded-full shrink-0"
      style={{
        background: `radial-gradient(circle at 34% 28%, #ffffff 0%, ${color} 46%, ${color} 70%, rgba(0,0,0,0.30) 100%)`,
        boxShadow: `0 1px 3px ${color}66, inset 0 -1px 2px rgba(0,0,0,0.22)`,
      }}
    />
  );
}

function GuideCard({
  title,
  subtitle,
  wave,
  color,
  theme,
  advice,
  caution,
}: {
  title: string;
  subtitle: string;
  wave: number;
  color: string;
  theme: string;
  advice: string;
  caution: string;
}) {
  return (
    <div className="bg-white/95 border border-[#ead9b0] rounded-[20px] p-4 shadow-[0_3px_14px_rgba(180,150,70,0.12)] space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <GemDot color={color} />
          <span className="text-base font-bold text-foreground">{title}</span>
        </div>
        <span className="text-2xl font-bold leading-none" style={{ color }}>{wave}<span className="text-xs text-muted font-medium">/100</span></span>
      </div>
      <p className="text-xs text-muted">{subtitle}</p>
      <p className="text-sm text-foreground/80">{theme}</p>
      <p className="text-xs text-accent-gold">▸ {advice}</p>
      <p className="text-xs text-muted">▸ {caution}</p>
    </div>
  );
}
