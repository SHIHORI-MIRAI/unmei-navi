/**
 * 月相カウントダウン＆開運日（毎日ひらきたくなる仕掛け用）
 *
 * - 月相：次の新月・満月までの日数、今日の月の節目（新月/上弦/満月/下弦）。
 *   calcMoonAge（簡易月齢）ベース。±1日程度の誤差はあるが「あと○日」には十分。
 * - 開運日：一粒万倍日（節月の地支×その日の地支）・天赦日（季節×その日の干支）。
 *   アプリの干支ロジック（calcMonthPillar / calcDayPillar）を再利用。
 *   2026年の実暦と照合：天赦日は全6日一致、一粒万倍日は節入り境界で±1日ずれる場合あり。
 */

import { calcMoonAge } from "./lucky";
import { calcMonthPillar, calcDayPillar, EARTHLY_BRANCHES } from "./stems-branches";
import type { Lang } from "../i18n/dict";

const SYNODIC = 29.53059;
const AGE_NEW = 0;
const AGE_FIRST_QUARTER = SYNODIC * 0.25; // 上弦 ≈ 7.38
const AGE_FULL = SYNODIC * 0.5; // 満月 ≈ 14.77
const AGE_LAST_QUARTER = SYNODIC * 0.75; // 下弦 ≈ 22.15

export interface MoonCountdown {
  moonAge: number;
  phaseName: string;
  phaseEmoji: string;
  /** 次の新月までの日数（今日が新月なら 0） */
  toNewMoon: number;
  /** 次の満月までの日数（今日が満月なら 0） */
  toFullMoon: number;
}

export interface SpecialDay {
  key: "shingetsu" | "jogen" | "mangetsu" | "kagen" | "ichiryu" | "tensha";
  emoji: string;
  label: string;
  desc: string;
}

/** 月齢から、次の新月・満月までのおおよその日数を返す。 */
export function getMoonCountdown(date: Date, lang: Lang = "ja"): MoonCountdown {
  const age = calcMoonAge(date);
  const toNewMoon = normalizeDays(SYNODIC - age);
  const toFullMoon = normalizeDays((AGE_FULL - age + SYNODIC) % SYNODIC);
  const isKo = lang === "ko";
  return {
    moonAge: age,
    phaseName: phaseName(age, isKo),
    phaseEmoji: phaseEmoji(age),
    toNewMoon,
    toFullMoon,
  };
}

function normalizeDays(d: number): number {
  const r = Math.round(((d % SYNODIC) + SYNODIC) % SYNODIC);
  return r >= Math.round(SYNODIC) ? 0 : r;
}

function phaseName(age: number, isKo: boolean): string {
  if (age < 1.8) return isKo ? "신월" : "新月";
  if (age < 7.4) return isKo ? "초승달" : "三日月";
  if (age < 9.2) return isKo ? "상현달" : "上弦の月";
  if (age < 14.8) return isKo ? "차오르는 달" : "十三夜";
  if (age < 16.6) return isKo ? "보름달" : "満月";
  if (age < 22.1) return isKo ? "기우는 달" : "寝待月";
  if (age < 23.9) return isKo ? "하현달" : "下弦の月";
  return isKo ? "그믐달" : "晦日月";
}

function phaseEmoji(age: number): string {
  if (age < 1.8) return "🌑";
  if (age < 7.4) return "🌒";
  if (age < 9.2) return "🌓";
  if (age < 14.8) return "🌔";
  if (age < 16.6) return "🌕";
  if (age < 22.1) return "🌖";
  if (age < 23.9) return "🌗";
  return "🌘";
}

function branchIndexOf(name: string): number {
  return EARTHLY_BRANCHES.findIndex((b) => b.name === name);
}

// 一粒万倍日：節月の地支index → その日の地支index（複数サイトで一致する標準表）
const ICHIRYU_TABLE: Record<number, number[]> = {
  2: [1, 6], // 寅月(立春〜)：丑・午
  3: [2, 9], // 卯月(啓蟄〜)：寅・酉
  4: [0, 3], // 辰月(清明〜)：子・卯
  5: [3, 4], // 巳月(立夏〜)：卯・辰
  6: [5, 6], // 午月(芒種〜)：巳・午
  7: [6, 9], // 未月(小暑〜)：午・酉
  8: [0, 7], // 申月(立秋〜)：子・未
  9: [3, 8], // 酉月(白露〜)：卯・申
  10: [6, 9], // 戌月(寒露〜)：午・酉
  11: [9, 10], // 亥月(立冬〜)：酉・戌
  0: [0, 11], // 子月(大雪〜)：子・亥
  1: [0, 3], // 丑月(小寒〜)：子・卯
};

// 天赦日：季節（節月の地支）→ その季節の干支
// 春(寅卯辰)=戊寅, 夏(巳午未)=甲午, 秋(申酉戌)=戊申, 冬(亥子丑)=甲子
function tenshaKanshi(monthBranchIdx: number): string {
  if ([2, 3, 4].includes(monthBranchIdx)) return "戊寅";
  if ([5, 6, 7].includes(monthBranchIdx)) return "甲午";
  if ([8, 9, 10].includes(monthBranchIdx)) return "戊申";
  return "甲子"; // 亥・子・丑
}

/** 今日が一粒万倍日かどうか（節月の地支 × その日の地支） */
export function isIchiryuManbaibi(date: Date): boolean {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const monthBranch = branchIndexOf(calcMonthPillar(y, m, d).branch.name);
  const dayBranch = branchIndexOf(calcDayPillar(y, m, d).branch.name);
  return (ICHIRYU_TABLE[monthBranch] ?? []).includes(dayBranch);
}

/** 今日が天赦日かどうか（季節 × その日の干支） */
export function isTenshanichi(date: Date): boolean {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const monthBranch = branchIndexOf(calcMonthPillar(y, m, d).branch.name);
  return calcDayPillar(y, m, d).kanshi === tenshaKanshi(monthBranch);
}

/**
 * 今日の「特別な日」ラベル一覧（月の節目＋開運日）。重要度の高い順。
 * 月の節目は月齢の境界±1.2日以内で表示。
 */
export function getSpecialDays(date: Date, lang: Lang = "ja"): SpecialDay[] {
  const isKo = lang === "ko";
  const out: SpecialDay[] = [];
  const age = calcMoonAge(date);
  const near = (target: number) => {
    const diff = Math.min(
      Math.abs(age - target),
      Math.abs(age - target + SYNODIC),
      Math.abs(age - target - SYNODIC)
    );
    return diff <= 1.2;
  };

  if (isTenshanichi(date)) {
    out.push({
      key: "tensha",
      emoji: "🎊",
      label: isKo ? "천사일" : "天赦日",
      desc: isKo
        ? "일 년에 몇 번뿐인 최강 개운일. 새로운 시작에 최적."
        : "年に数回の最強開運日。新しいことを始めるのに最適。",
    });
  }
  if (isIchiryuManbaibi(date)) {
    out.push({
      key: "ichiryu",
      emoji: "🌾",
      label: isKo ? "일립만배일" : "一粒万倍日",
      desc: isKo
        ? "한 알이 만 배가 되는 날. 시작하면 크게 자라납니다."
        : "一粒が万倍に実る日。始めたことが大きく育ちます。",
    });
  }
  if (near(AGE_NEW)) {
    out.push({
      key: "shingetsu",
      emoji: "🌑",
      label: isKo ? "신월" : "新月",
      desc: isKo
        ? "소원을 적고 씨앗을 뿌리는 날. 새 출발에."
        : "願いを書いて種をまく日。新しいスタートに。",
    });
  } else if (near(AGE_FULL)) {
    out.push({
      key: "mangetsu",
      emoji: "🌕",
      label: isKo ? "보름달" : "満月",
      desc: isKo
        ? "감사와 내려놓음의 날. 결실을 맺는 때."
        : "感謝と手放しの日。実りを受け取るとき。",
    });
  } else if (near(AGE_FIRST_QUARTER)) {
    out.push({
      key: "jogen",
      emoji: "🌓",
      label: isKo ? "상현달" : "上弦の月",
      desc: isKo ? "결정하고 행동으로 옮기는 날." : "決めて行動に移すとき。",
    });
  } else if (near(AGE_LAST_QUARTER)) {
    out.push({
      key: "kagen",
      emoji: "🌗",
      label: isKo ? "하현달" : "下弦の月",
      desc: isKo ? "정리하고 돌아보는 날." : "手放し、ふり返るとき。",
    });
  }

  return out;
}

// =====================================================================
//  年間の開運日カレンダー（その年の全員共通）
//  「2027年の取扱説明書」などに、手帳へ書き写せる一覧として載せる用。
// =====================================================================

export interface YearAuspiciousDay {
  month: number;
  day: number;
  weekday: string; // 日〜土
  alsoIchiryu?: boolean; // 天赦日が一粒万倍日と重なる日
}

export interface YearAuspicious {
  year: number;
  tensha: YearAuspiciousDay[]; // 天赦日（年に数回の最強開運日）
  newMoons: YearAuspiciousDay[]; // 新月（願い・スタートに）
  fullMoons: YearAuspiciousDay[]; // 満月（感謝・手放しに）
}

const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"];

function toYearDay(d: Date, extra?: Partial<YearAuspiciousDay>): YearAuspiciousDay {
  return {
    month: d.getMonth() + 1,
    day: d.getDate(),
    weekday: WEEKDAY_JA[d.getDay()],
    ...extra,
  };
}

/**
 * 指定年の開運日カレンダー。生年月日に依存しない「その年の共通の吉日」。
 *  - 天赦日：季節×干支から算出（一粒万倍日と重なる日は特に強い）
 *  - 新月／満月：簡易月齢から検出（±1日程度の誤差はありうる）
 */
export function getYearAuspiciousDays(year: number): YearAuspicious {
  const tensha: YearAuspiciousDay[] = [];
  const newMoons: YearAuspiciousDay[] = [];
  const fullMoons: YearAuspiciousDay[] = [];

  const end = new Date(year, 11, 31);
  let prev = new Date(year - 1, 11, 31);
  let prevAge = calcMoonAge(prev);

  for (
    let d = new Date(year, 0, 1);
    d <= end;
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  ) {
    const age = calcMoonAge(d);

    if (isTenshanichi(d)) {
      tensha.push(toYearDay(d, isIchiryuManbaibi(d) ? { alsoIchiryu: true } : undefined));
    }

    // 新月：月齢が周期末（≈29）から 0 へ戻る境目。prev と d の近い方を採用。
    if (age < prevAge) {
      const pickPrev = SYNODIC - prevAge < age && prev.getFullYear() === year;
      newMoons.push(toYearDay(pickPrev ? prev : d));
    }

    // 満月：月齢が AGE_FULL を上向きに通過。近い方を採用。
    if (prevAge < AGE_FULL && age >= AGE_FULL) {
      const pickPrev = AGE_FULL - prevAge < age - AGE_FULL && prev.getFullYear() === year;
      fullMoons.push(toYearDay(pickPrev ? prev : d));
    }

    prev = d;
    prevAge = age;
  }

  return { year, tensha, newMoons, fullMoons };
}
