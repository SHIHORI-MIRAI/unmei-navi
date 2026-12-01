"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { loadProfiles, loadProfile, type UserProfile } from "@/lib/storage";
import {
  calcCurrentFortune,
  comparePairTiming,
  buildPairReading,
  type CurrentFortune,
} from "@/lib/divination";
import {
  calcCompatibility,
  MODE_LABELS,
  modeLabel,
  type RelationMode,
} from "@/lib/divination/compatibility";
import {
  personCategoryLabel,
  personCategoryClass,
} from "@/lib/person-categories";
import { useI18n } from "@/lib/i18n/provider";
import type { Lang } from "@/lib/i18n/dict";

/** この画面固有の文言（dict.ts は編集禁止のためローカルで保持） */
const L: Record<Lang, Record<string, string>> = {
  ja: {
    title: "運勢の照らし合わせ",
    personA: "一人目",
    personB: "二人目",
    choosePeople: "二人を選んで比べる",
    pickHint:
      "自分も含め、登録した人から自由に二人を選べます。受講生同士・ご家族同士など、気になる組み合わせで見てみてください。",
    needPeople:
      "照らし合わせるには、人物を2人以上（自分＋だれか、または登録した人同士）登録してください。",
    toProfile: "+ 人物を登録する",
    nowTitle: "今の運勢を並べて見る",
    thisYear: "今年",
    thisMonth: "今月",
    nineStar: "九星・今年",
    tenchuYear: "天中殺の年",
    energyYear: "運気の波",
    energyStar: "九星エネ",
    adviceArrow: "過ごし方",
    overlapTitle: "二人の運勢の重なり",
    compatTitle: "相性診断",
    overall: "総合相性",
    byDivination: "占術別",
    readingTitle: "総合の読み解き",
    numerology: "数秘術",
    mayan: "マヤ暦",
    nineStarDim: "九星気学",
    fourPillars: "四柱推命",
    disclaimer:
      "※ 占いは参考情報です。人間関係や人生の判断は、ご自身の実感を大切に行ってください。",
    loading: "読み込み中…",
  },
  ko: {
    title: "운세 비교",
    personA: "첫 번째",
    personB: "두 번째",
    choosePeople: "두 사람을 선택해 비교",
    pickHint:
      "본인을 포함해 등록한 사람 중에서 자유롭게 두 명을 선택할 수 있어요. 수강생끼리·가족끼리 등 궁금한 조합으로 살펴보세요.",
    needPeople:
      "비교하려면 인물을 두 명 이상(본인+누군가, 또는 등록한 사람끼리) 등록해 주세요.",
    toProfile: "+ 인물 등록하기",
    nowTitle: "지금의 운세를 나란히 보기",
    thisYear: "올해",
    thisMonth: "이번 달",
    nineStar: "구성·올해",
    tenchuYear: "천중살의 해",
    energyYear: "운기 흐름",
    energyStar: "구성 에너지",
    adviceArrow: "보내는 법",
    overlapTitle: "두 사람의 운세 겹침",
    compatTitle: "궁합 진단",
    overall: "종합 궁합",
    byDivination: "점술별",
    readingTitle: "종합 풀이",
    numerology: "수비학",
    mayan: "마야력",
    nineStarDim: "구성기학",
    fourPillars: "사주",
    disclaimer:
      "※ 점술은 참고 정보입니다. 인간관계나 인생의 판단은 자신의 실감을 소중히 여겨 주세요.",
    loading: "로딩 중…",
  },
};

function energyColor(v: number): string {
  return v >= 70 ? "#f97316" : v >= 50 ? "#eab308" : "#a0917b";
}

const TONE_STYLE: Record<string, string> = {
  sync: "bg-accent-orange/10 border-accent-orange/30",
  complement: "bg-sky-50 border-sky-200",
  rest: "bg-violet-50 border-violet-200",
  mixed: "bg-card-bg border-card-border",
};

/** 自分以外の種別かどうか */
function isOther(p: UserProfile): boolean {
  return (p.category ?? "self") !== "self";
}

function CompareInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const { lang } = useI18n();
  const tx = L[lang];

  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [aId, setAId] = useState("");
  const [bId, setBId] = useState("");
  const [mode, setMode] = useState<RelationMode>("family");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const list = loadProfiles();
    setProfiles(list);
    if (list.length === 0) {
      router.push("/profile");
      return;
    }

    const active = loadProfile();
    const selfId = active?.id || list[0].id;
    const others = list.filter(isOther);

    // 別人の候補を selfId/除外IDとかぶらないように選ぶ
    const pickDistinct = (exclude: string[]): string => {
      const other = others.find((p) => !exclude.includes(p.id));
      if (other) return other.id;
      const any = list.find((p) => !exclude.includes(p.id));
      return any ? any.id : exclude[exclude.length - 1] ?? selfId;
    };

    const qid = sp.get("id");
    const qValid = !!qid && list.some((p) => p.id === qid);

    let a: string;
    let b: string;
    if (qValid) {
      // 特定の人物ページから来た場合は「自分 × その人」。どちらも後から自由に変更可能。
      a = selfId;
      b = qid as string;
      if (a === b) a = pickDistinct([b]);
    } else if (others.length >= 2) {
      // 人物帳トップなどから来た場合は「登録した他者どうし」を既定にする
      a = others[0].id;
      b = others[1].id;
    } else if (others.length === 1) {
      a = others[0].id;
      b = selfId === others[0].id ? pickDistinct([others[0].id]) : selfId;
    } else {
      a = selfId;
      b = selfId; // 自分しかいない → needPeople 表示
    }

    setAId(a);
    setBId(b);
    setReady(true);
  }, [router, sp]);

  const aP = useMemo(
    () => profiles.find((p) => p.id === aId) || null,
    [profiles, aId]
  );
  const bP = useMemo(
    () => profiles.find((p) => p.id === bId) || null,
    [profiles, bId]
  );

  // 一人目を変更して二人目と重複したら、二人目を別の人へ寄せる
  function handlePickA(v: string) {
    setAId(v);
    if (v === bId) {
      const alt = profiles.find((p) => p.id !== v);
      if (alt) setBId(alt.id);
    }
  }

  const nameA = aP?.name || tx.personA;
  const nameB = bP?.name || tx.personB;

  const data = useMemo(() => {
    if (!aP || !bP || aP.id === bP.id) return null;
    try {
      const now = new Date();
      const aF = calcCurrentFortune(aP.birthDate, now, lang);
      const bF = calcCurrentFortune(bP.birthDate, now, lang);
      const compat = calcCompatibility(aP.birthDate, bP.birthDate, mode, lang);
      const timing = comparePairTiming(aF, bF, nameA, nameB, lang);
      const reading = buildPairReading(
        nameA,
        nameB,
        aF,
        bF,
        compat,
        timing,
        lang
      );
      return { aF, bF, compat, timing, reading };
    } catch {
      return null;
    }
  }, [aP, bP, mode, lang, nameA, nameB]);

  if (!ready) {
    return <p className="text-muted text-center py-10">{tx.loading}</p>;
  }

  const canCompare = profiles.length >= 2;

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-accent-orange flex items-center gap-2">
        <span className="text-accent-gold">☯</span>
        {tx.title}
      </h2>

      {/* 関係モード */}
      <div className="grid grid-cols-3 gap-1.5">
        {(Object.keys(MODE_LABELS) as RelationMode[]).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`py-2 rounded-xl text-xs font-medium border transition-all ${
              mode === m
                ? "bg-accent-orange text-white border-accent-orange shadow-sm"
                : "bg-card-bg border-card-border text-muted hover:text-accent-orange"
            }`}
          >
            {modeLabel(m, lang)}
          </button>
        ))}
      </div>

      {/* 二人の選択 */}
      <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-3">
        <label className="text-xs font-medium text-muted">
          {tx.choosePeople}
        </label>
        <div className="grid grid-cols-1 gap-2">
          <div className="space-y-1">
            <span className="text-[11px] text-accent-gold">① {tx.personA}</span>
            <select
              value={aId}
              onChange={(e) => handlePickA(e.target.value)}
              className="w-full bg-background border border-card-border rounded-lg px-3 py-2 text-sm text-foreground"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || "—"}（{personCategoryLabel(p.category, lang)}・
                  {p.birthDate}）
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <span className="text-[11px] text-accent-gold">② {tx.personB}</span>
            <select
              value={bId}
              onChange={(e) => setBId(e.target.value)}
              className="w-full bg-background border border-card-border rounded-lg px-3 py-2 text-sm text-foreground"
            >
              {profiles
                .filter((p) => p.id !== aId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || "—"}（{personCategoryLabel(p.category, lang)}・
                    {p.birthDate}）
                  </option>
                ))}
            </select>
          </div>
        </div>
        {canCompare ? (
          <p className="text-[11px] text-muted leading-relaxed">{tx.pickHint}</p>
        ) : (
          <div className="text-center space-y-2 pt-1">
            <p className="text-xs text-muted">{tx.needPeople}</p>
            <Link
              href="/profile"
              className="inline-block text-xs bg-accent-orange text-white px-4 py-2 rounded-full hover:bg-accent-orange/90 transition-colors"
            >
              {tx.toProfile}
            </Link>
          </div>
        )}
      </div>

      {data && aP && bP && (
        <div className="space-y-3">
          {/* 今の運勢・並べ比較 */}
          <section className="space-y-2">
            <h3 className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
              <span>◈</span> {tx.nowTitle}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <FortuneColumn
                name={nameA}
                category={personCategoryLabel(aP.category, lang)}
                categoryClass={personCategoryClass(aP.category)}
                fortune={data.aF}
                tx={tx}
              />
              <FortuneColumn
                name={nameB}
                category={personCategoryLabel(bP.category, lang)}
                categoryClass={personCategoryClass(bP.category)}
                fortune={data.bF}
                tx={tx}
              />
            </div>
          </section>

          {/* 重なり */}
          <section
            className={`border rounded-2xl p-4 shadow-sm space-y-1.5 ${
              TONE_STYLE[data.timing.tone] ?? TONE_STYLE.mixed
            }`}
          >
            <h3 className="text-sm font-bold text-accent-orange flex items-center gap-1.5">
              <span>✦</span> {tx.overlapTitle}
            </h3>
            <p className="text-sm font-medium text-foreground">
              {data.timing.headline}
            </p>
            <p className="text-xs text-foreground/80 leading-relaxed">
              {data.timing.body}
            </p>
          </section>

          {/* 相性 */}
          <section className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
                <span>◈</span> {tx.compatTitle}（{modeLabel(mode, lang)}）
              </h3>
              <span className="text-2xl font-bold text-accent-orange">
                {data.compat.overall}
                <span className="text-xs text-muted ml-0.5">/100</span>
              </span>
            </div>
            <div className="w-full bg-background rounded-full h-2.5">
              <div
                className="h-2.5 rounded-full transition-all duration-500"
                style={{
                  width: `${data.compat.overall}%`,
                  backgroundColor: energyColor(data.compat.overall),
                }}
              />
            </div>
            <div className="grid grid-cols-1 gap-2 pt-1">
              <DimBar title={tx.numerology} color="#8b5cf6" d={data.compat.numerology} />
              <DimBar title={tx.mayan} color="#e11d48" d={data.compat.mayan} />
              <DimBar title={tx.nineStarDim} color="#10b981" d={data.compat.nineStar} />
              <DimBar title={tx.fourPillars} color="#06b6d4" d={data.compat.fourPillars} />
            </div>
          </section>

          {/* 総合読み解き */}
          <section className="bg-gradient-to-br from-accent-orange/5 to-card-bg border border-accent-orange/20 rounded-2xl p-4 shadow-sm space-y-2">
            <h3 className="text-sm font-medium text-accent-orange flex items-center gap-1.5">
              <span>❖</span> {tx.readingTitle}
            </h3>
            <div className="space-y-2.5">
              {data.reading.split("\n\n").map((para, i) => (
                <p
                  key={i}
                  className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap"
                >
                  {para}
                </p>
              ))}
            </div>
          </section>
        </div>
      )}

      <p className="text-center text-xs text-muted/60 px-4">{tx.disclaimer}</p>
    </div>
  );
}

function EnergyBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between">
        <span className="text-[9px] text-muted">{label}</span>
        <span className="text-[9px] text-muted">{value}</span>
      </div>
      <div className="w-full bg-background rounded-full h-1.5">
        <div
          className="h-1.5 rounded-full"
          style={{ width: `${value}%`, backgroundColor: energyColor(value) }}
        />
      </div>
    </div>
  );
}

function ThemeBlock({
  label,
  theme,
  advice,
  adviceArrow,
}: {
  label: string;
  theme: string;
  advice?: string;
  adviceArrow: string;
}) {
  return (
    <div className="bg-background rounded-lg px-2 py-1.5 space-y-1">
      <p className="text-muted text-[9px]">{label}</p>
      <p className="text-foreground text-[11px] leading-tight font-medium">
        {theme}
      </p>
      {advice && (
        <p className="text-muted text-[10px] leading-snug">
          <span className="text-accent-gold">{adviceArrow}▸</span> {advice}
        </p>
      )}
    </div>
  );
}

function FortuneColumn({
  name,
  category,
  categoryClass,
  fortune,
  tx,
}: {
  name: string;
  category: string;
  categoryClass: string;
  fortune: CurrentFortune;
  tx: Record<string, string>;
}) {
  return (
    <div className="bg-card-bg border border-card-border rounded-2xl p-3 shadow-sm space-y-2">
      <div className="text-center space-y-1">
        <p className="text-sm font-medium text-foreground truncate">{name}</p>
        <span
          className={`inline-block text-[9px] px-1.5 py-0.5 rounded-full ${categoryClass}`}
        >
          {category}
        </span>
      </div>
      <div className="text-center">
        <div className="text-2xl">{fortune.yearSeasonIcon}</div>
        <p className="text-[11px] text-accent-orange font-medium leading-tight mt-0.5">
          {fortune.yearSeason}
        </p>
      </div>

      {/* エネルギー（数秘の波・九星） */}
      <div className="space-y-1.5">
        <EnergyBar label={tx.energyYear} value={fortune.energy} />
        <EnergyBar label={tx.energyStar} value={fortune.nineStarEnergy} />
      </div>

      <div className="space-y-1.5">
        <ThemeBlock
          label={tx.thisYear}
          theme={fortune.yearTheme}
          advice={fortune.yearAdvice}
          adviceArrow={tx.adviceArrow}
        />
        <ThemeBlock
          label={tx.thisMonth}
          theme={fortune.monthTheme}
          advice={fortune.monthAdvice}
          adviceArrow={tx.adviceArrow}
        />
        <ThemeBlock
          label={tx.nineStar}
          theme={fortune.nineStarTheme}
          advice={fortune.nineStarAdvice}
          adviceArrow={tx.adviceArrow}
        />
      </div>

      {fortune.isTenchuYear && (
        <p className="text-center text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">
          {tx.tenchuYear}（{fortune.tenchuName}）
        </p>
      )}
    </div>
  );
}

function DimBar({
  title,
  color,
  d,
}: {
  title: string;
  color: string;
  d: { score: number; label: string; detail: string };
}) {
  return (
    <div className="bg-background rounded-lg px-2.5 py-2 space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-foreground font-medium">
          {title}
          <span className="text-muted font-normal ml-1.5">{d.label}</span>
        </span>
        <span className="text-[11px] font-bold" style={{ color }}>
          {d.score}
        </span>
      </div>
      <div className="w-full bg-card-bg rounded-full h-1">
        <div
          className="h-1 rounded-full"
          style={{ width: `${d.score}%`, backgroundColor: color }}
        />
      </div>
      <p className="text-[10px] text-muted leading-snug">{d.detail}</p>
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<p className="text-muted text-center py-10">…</p>}>
      <CompareInner />
    </Suspense>
  );
}
