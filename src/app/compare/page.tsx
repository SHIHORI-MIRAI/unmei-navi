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
import { personCategoryLabel } from "@/lib/person-categories";
import { useI18n } from "@/lib/i18n/provider";
import type { Lang } from "@/lib/i18n/dict";

/** この画面固有の文言（dict.ts は編集禁止のためローカルで保持） */
const L: Record<Lang, Record<string, string>> = {
  ja: {
    title: "運勢の照らし合わせ",
    self: "自分",
    other: "相手",
    choosePeople: "二人を選ぶ",
    needPeople: "照らし合わせるには、自分以外の人をもう一人登録してください。",
    toProfile: "+ 人物を登録する",
    nowTitle: "今の運勢を並べて見る",
    thisYear: "今年",
    thisMonth: "今月",
    nineStar: "九星・今年",
    tenchuYear: "天中殺の年",
    energy: "運気エネルギー",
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
    self: "나",
    other: "상대",
    choosePeople: "두 사람 선택",
    needPeople: "비교하려면 본인 외에 다른 사람을 한 명 더 등록해 주세요.",
    toProfile: "+ 인물 등록하기",
    nowTitle: "지금의 운세를 나란히 보기",
    thisYear: "올해",
    thisMonth: "이번 달",
    nineStar: "구성·올해",
    tenchuYear: "천중살의 해",
    energy: "운기 에너지",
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

function CompareInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const { lang } = useI18n();
  const tx = L[lang];

  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [selfId, setSelfId] = useState("");
  const [otherId, setOtherId] = useState("");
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
    const a = active?.id || list[0].id;
    setSelfId(a);

    // ?id= があればそれを相手に、なければ自分以外の先頭
    const qid = sp.get("id");
    const validQ = qid && list.some((p) => p.id === qid && p.id !== a);
    const fallback = list.find((p) => p.id !== a)?.id || "";
    setOtherId(validQ ? (qid as string) : fallback);
    setReady(true);
  }, [router, sp]);

  const selfP = useMemo(
    () => profiles.find((p) => p.id === selfId) || null,
    [profiles, selfId]
  );
  const otherP = useMemo(
    () => profiles.find((p) => p.id === otherId) || null,
    [profiles, otherId]
  );

  const data = useMemo(() => {
    if (!selfP || !otherP || selfP.id === otherP.id) return null;
    try {
      const now = new Date();
      const selfF = calcCurrentFortune(selfP.birthDate, now, lang);
      const otherF = calcCurrentFortune(otherP.birthDate, now, lang);
      const compat = calcCompatibility(
        selfP.birthDate,
        otherP.birthDate,
        mode,
        lang
      );
      const timing = comparePairTiming(
        selfF,
        otherF,
        selfP.name || tx.self,
        otherP.name || tx.other,
        lang
      );
      const reading = buildPairReading(
        selfP.name || tx.self,
        otherP.name || tx.other,
        selfF,
        otherF,
        compat,
        timing,
        lang
      );
      return { selfF, otherF, compat, timing, reading };
    } catch {
      return null;
    }
  }, [selfP, otherP, mode, lang, tx.self, tx.other]);

  if (!ready) {
    return <p className="text-muted text-center py-10">{tx.loading}</p>;
  }

  const hasOthers = profiles.some((p) => p.id !== selfId);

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
        <label className="text-xs font-medium text-muted">{tx.choosePeople}</label>
        <div className="grid grid-cols-1 gap-2">
          <div className="space-y-1">
            <span className="text-[11px] text-accent-gold">{tx.self}</span>
            <select
              value={selfId}
              onChange={(e) => setSelfId(e.target.value)}
              className="w-full bg-background border border-card-border rounded-lg px-3 py-2 text-sm text-foreground"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || "—"}（{p.birthDate}）
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <span className="text-[11px] text-accent-gold">{tx.other}</span>
            <select
              value={otherId}
              onChange={(e) => setOtherId(e.target.value)}
              className="w-full bg-background border border-card-border rounded-lg px-3 py-2 text-sm text-foreground"
            >
              {profiles
                .filter((p) => p.id !== selfId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || "—"}（{personCategoryLabel(p.category, lang)}・
                    {p.birthDate}）
                  </option>
                ))}
            </select>
          </div>
        </div>
        {!hasOthers && (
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

      {data && selfP && otherP && (
        <div className="space-y-3">
          {/* 今の運勢・並べ比較 */}
          <section className="space-y-2">
            <h3 className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
              <span>◈</span> {tx.nowTitle}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <FortuneColumn
                name={selfP.name || tx.self}
                fortune={data.selfF}
                tx={tx}
              />
              <FortuneColumn
                name={otherP.name || tx.other}
                fortune={data.otherF}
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
            <div className="grid grid-cols-2 gap-2 pt-1">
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

function FortuneColumn({
  name,
  fortune,
  tx,
}: {
  name: string;
  fortune: CurrentFortune;
  tx: Record<string, string>;
}) {
  return (
    <div className="bg-card-bg border border-card-border rounded-2xl p-3 shadow-sm space-y-2">
      <p className="text-sm font-medium text-foreground truncate text-center">
        {name}
      </p>
      <div className="text-center">
        <div className="text-2xl">{fortune.yearSeasonIcon}</div>
        <p className="text-[11px] text-accent-orange font-medium leading-tight mt-0.5">
          {fortune.yearSeason}
        </p>
      </div>

      {/* エネルギー */}
      <div className="space-y-0.5">
        <div className="flex items-center justify-between">
          <span className="text-[9px] text-muted">{tx.energy}</span>
          <span className="text-[9px] text-muted">{fortune.energy}</span>
        </div>
        <div className="w-full bg-background rounded-full h-1.5">
          <div
            className="h-1.5 rounded-full"
            style={{
              width: `${fortune.energy}%`,
              backgroundColor: energyColor(fortune.energy),
            }}
          />
        </div>
      </div>

      <div className="space-y-1.5 text-[11px]">
        <div className="bg-background rounded-lg px-2 py-1">
          <p className="text-muted text-[9px]">{tx.thisYear}</p>
          <p className="text-foreground leading-tight">{fortune.yearTheme}</p>
        </div>
        <div className="bg-background rounded-lg px-2 py-1">
          <p className="text-muted text-[9px]">{tx.thisMonth}</p>
          <p className="text-foreground leading-tight">{fortune.monthTheme}</p>
        </div>
        <div className="bg-background rounded-lg px-2 py-1">
          <p className="text-muted text-[9px]">{tx.nineStar}</p>
          <p className="text-foreground leading-tight">{fortune.nineStarTheme}</p>
        </div>
      </div>

      {fortune.isTenchuYear && (
        <p className="text-center text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">
          {tx.tenchuYear}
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
        <span className="text-[11px] text-foreground">{title}</span>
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
      <p className="text-[10px] text-muted leading-tight">{d.label}</p>
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense
      fallback={<p className="text-muted text-center py-10">…</p>}
    >
      <CompareInner />
    </Suspense>
  );
}
