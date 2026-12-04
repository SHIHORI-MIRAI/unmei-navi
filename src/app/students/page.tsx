"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  loadPeople,
  countReadingLogs,
  type UserProfile,
  type ProfileCategory,
} from "@/lib/storage";
import {
  calcSanmeigaku,
  calcFourPillars,
  calcNineStar,
  checkTenchusatsuYear,
} from "@/lib/divination";
import {
  personCategoryLabel,
  personCategoryClass,
} from "@/lib/person-categories";
import { useI18n } from "@/lib/i18n/provider";
import type { Lang } from "@/lib/i18n/dict";

type FilterType = "all" | ProfileCategory;

/** この画面固有の文言（dict.ts は編集禁止のためローカルで保持） */
const L: Record<Lang, Record<string, string>> = {
  ja: {
    title: "人物帳",
    add: "+ 追加",
    intro:
      "プロフィール設定で登録した家族・知人・受講生・顧客がここに並びます。カードをタップすると、その人の強み・今月の運勢・天中殺・鑑定メモが見られ、自分と運勢を照らし合わせられます。",
    tabAll: "すべて",
    emptyAll: "まだ誰も登録されていません",
    emptyFiltered: "この種別の人はまだ登録されていません",
    toProfile: "プロフィール設定で追加",
    emptyHint:
      "プロフィール設定で「自分」以外の種別（家族・知人・受講生・顧客）を選んで登録すると、ここに表示されます",
    noName: "名前未設定",
    ageSuffix: "歳",
    tenchuYear: "天中殺年",
    mainStar: "主星",
    dayMaster: "日主",
    honmeisei: "本命星",
    tenchu: "天中殺",
    records: "記録",
    recordsSuffix: "件",
    compare: "自分と照らし合わせ →",
    pairCompare: "👥 二人を選んで照らし合わせる",
    pairCompareSub: "自分も含め、気になる二人の相性・今の運勢を見比べられます",
  },
  ko: {
    title: "인물첩",
    add: "+ 추가",
    intro:
      "프로필 설정에서 등록한 가족·지인·수강생·고객이 여기에 표시됩니다. 카드를 탭하면 그 사람의 강점·이번 달 운세·천중살·감정 메모를 볼 수 있고, 나와 운세를 비교할 수 있어요.",
    tabAll: "전체",
    emptyAll: "아직 아무도 등록되지 않았습니다",
    emptyFiltered: "이 분류의 사람은 아직 등록되지 않았습니다",
    toProfile: "프로필 설정에서 추가",
    emptyHint:
      "프로필 설정에서 '본인' 이외의 분류(가족·지인·수강생·고객)를 선택해 등록하면 여기에 표시됩니다",
    noName: "이름 미설정",
    ageSuffix: "세",
    tenchuYear: "천중살 해",
    mainStar: "주성",
    dayMaster: "일주",
    honmeisei: "본명성",
    tenchu: "천중살",
    records: "기록",
    recordsSuffix: "건",
    compare: "나와 비교 →",
    pairCompare: "👥 두 사람을 선택해 비교하기",
    pairCompareSub: "본인을 포함해 궁금한 두 사람의 궁합·지금의 운세를 비교할 수 있어요",
  },
};

const FILTER_ORDER: FilterType[] = ["all", "family", "friend", "student", "client"];

function calcAge(birthDate: string): number | null {
  if (!birthDate) return null;
  const [y, m, d] = birthDate.split("-").map(Number);
  if (!y || !m || !d) return null;
  const today = new Date();
  let age = today.getFullYear() - y;
  const beforeBirthday =
    today.getMonth() + 1 < m ||
    (today.getMonth() + 1 === m && today.getDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}

interface PersonSummary {
  profile: UserProfile;
  age: number | null;
  mainStarName: string;
  dayMasterStem: string;
  honmeiseiName: string;
  tenchuName: string;
  isTenchuYear: boolean;
  logCount: number;
}

function buildSummary(profile: UserProfile, lang: Lang): PersonSummary {
  const sanmei = calcSanmeigaku(profile.birthDate, lang);
  const fourP = calcFourPillars(profile.birthDate, profile.birthTime, lang);
  const nine = calcNineStar(profile.birthDate, new Date().getFullYear(), lang);
  const isTenchuYear = checkTenchusatsuYear(
    profile.birthDate,
    new Date().getFullYear(),
    lang
  ).isTenchusatsu;
  return {
    profile,
    age: calcAge(profile.birthDate),
    mainStarName: sanmei.mainStar.name,
    dayMasterStem: fourP.dayMaster.stem,
    honmeiseiName: nine.honmeisei.name,
    tenchuName: sanmei.tenchu.name,
    isTenchuYear,
    logCount: countReadingLogs(profile.id),
  };
}

export default function PeoplePage() {
  const { lang } = useI18n();
  const tx = L[lang];
  const [people, setPeople] = useState<UserProfile[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<FilterType>("all");

  useEffect(() => {
    setPeople(loadPeople());
    setLoaded(true);
  }, []);

  const counts = useMemo(() => {
    const c: Record<FilterType, number> = {
      all: people.length,
      self: 0,
      family: 0,
      friend: 0,
      student: 0,
      client: 0,
    };
    for (const p of people) {
      const cat = (p.category ?? "self") as ProfileCategory;
      if (cat in c) c[cat] += 1;
    }
    return c;
  }, [people]);

  const summaries = useMemo<PersonSummary[]>(() => {
    return people
      .filter((p) => p.birthDate)
      .filter((p) => filter === "all" || (p.category ?? "self") === filter)
      .map((p) => {
        try {
          return buildSummary(p, lang);
        } catch {
          return {
            profile: p,
            age: calcAge(p.birthDate),
            mainStarName: "—",
            dayMasterStem: "—",
            honmeiseiName: "—",
            tenchuName: "—",
            isTenchuYear: false,
            logCount: countReadingLogs(p.id),
          };
        }
      });
  }, [people, filter, lang]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-accent-orange flex items-center gap-2">
          <span className="text-accent-gold">✦</span>
          {tx.title}
        </h2>
        <Link
          href="/profile"
          className="text-xs bg-accent-orange text-white px-3 py-1.5 rounded-full hover:bg-accent-orange/90 transition-colors"
        >
          {tx.add}
        </Link>
      </div>

      <p className="text-xs text-muted leading-relaxed">{tx.intro}</p>

      {/* 二人を選んで照らし合わせる（自分固定ではなく自由に二人選べる導線） */}
      {loaded && people.length >= 1 && (
        <Link
          href="/compare"
          className="block bg-gradient-to-br from-accent-orange/10 to-card-bg border border-accent-orange/30 rounded-2xl p-3.5 shadow-sm hover:border-accent-orange/60 transition-colors"
        >
          <p className="text-sm font-medium text-accent-orange">
            {tx.pairCompare}
          </p>
          <p className="text-[11px] text-muted mt-0.5 leading-relaxed">
            {tx.pairCompareSub}
          </p>
        </Link>
      )}

      {/* フィルタタブ（横スクロール） */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {FILTER_ORDER.map((value) => {
          const label =
            value === "all"
              ? tx.tabAll
              : personCategoryLabel(value as ProfileCategory, lang);
          return (
            <button
              key={value}
              onClick={() => setFilter(value)}
              className={`flex-shrink-0 py-2 px-3 rounded-xl text-xs border transition-colors ${
                filter === value
                  ? "bg-accent-orange text-white border-accent-orange"
                  : "bg-card-bg text-foreground border-card-border hover:border-accent-orange/50"
              }`}
            >
              {label} ({counts[value]})
            </button>
          );
        })}
      </div>

      {loaded && summaries.length === 0 && (
        <div className="bg-card-bg border border-card-border rounded-2xl p-6 shadow-sm text-center space-y-3">
          <p className="text-sm text-muted">
            {filter === "all" ? tx.emptyAll : tx.emptyFiltered}
          </p>
          <Link
            href="/profile"
            className="inline-block bg-accent-orange text-white px-6 py-2.5 rounded-full text-sm font-medium hover:bg-accent-orange/90 transition-colors"
          >
            {tx.toProfile}
          </Link>
          <p className="text-[11px] text-muted/80">{tx.emptyHint}</p>
        </div>
      )}

      <div className="space-y-3">
        {summaries.map((s) => (
          <div
            key={s.profile.id}
            className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm hover:border-accent-orange/50 transition-colors"
          >
            <Link href={`/students/${s.profile.id}`} className="block">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-base font-medium text-foreground truncate">
                      {s.profile.name || tx.noName}
                    </p>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full ${personCategoryClass(
                        s.profile.category
                      )}`}
                    >
                      {personCategoryLabel(s.profile.category, lang)}
                    </span>
                    {s.age !== null && (
                      <span className="text-[11px] text-muted">
                        {s.age}
                        {tx.ageSuffix}
                      </span>
                    )}
                    {s.isTenchuYear && (
                      <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">
                        {tx.tenchuYear}
                      </span>
                    )}
                    {s.logCount > 0 && (
                      <span className="text-[10px] bg-accent-gold/15 text-accent-gold px-1.5 py-0.5 rounded-full">
                        📝 {tx.records} {s.logCount}
                        {tx.recordsSuffix}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted mt-0.5">
                    {s.profile.birthDate.replace(/-/g, "/")}
                    {s.profile.birthPlace ? ` / ${s.profile.birthPlace}` : ""}
                  </p>
                </div>
                <span className="text-accent-gold text-sm flex-shrink-0">›</span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                <div className="bg-background rounded-lg px-2 py-1.5">
                  <p className="text-muted">{tx.mainStar}</p>
                  <p className="text-foreground font-medium">{s.mainStarName}</p>
                </div>
                <div className="bg-background rounded-lg px-2 py-1.5">
                  <p className="text-muted">{tx.dayMaster}</p>
                  <p className="text-foreground font-medium">{s.dayMasterStem}</p>
                </div>
                <div className="bg-background rounded-lg px-2 py-1.5">
                  <p className="text-muted">{tx.honmeisei}</p>
                  <p className="text-foreground font-medium">{s.honmeiseiName}</p>
                </div>
              </div>

              <p className="mt-2 text-[11px] text-muted">
                {tx.tenchu}：<span className="text-foreground">{s.tenchuName}</span>
              </p>

              {s.profile.note && (
                <p className="mt-2 text-xs text-foreground/80 line-clamp-2 whitespace-pre-wrap">
                  📝 {s.profile.note}
                </p>
              )}
            </Link>

            <Link
              href={`/compare?id=${s.profile.id}`}
              className="mt-3 inline-flex items-center gap-1 text-xs text-accent-orange font-medium hover:text-accent-light transition-colors"
            >
              {tx.compare}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
