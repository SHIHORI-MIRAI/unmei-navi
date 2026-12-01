/**
 * 照らし合わせエンジン
 *
 * 登録した人（家族・知人・受講生・顧客）と自分の「今の運勢」を並べて比較し、
 * 二人の運気の重なり方と、総合の読み解き文章を生成する。
 *
 * - calcCurrentFortune : 1人ぶんの「今（今年・今月）の運勢」をまとめる
 * - comparePairTiming  : 2人の今の運気がどう重なるかを言語化
 * - buildPairReading   : 相性＋今の運気から、二人へのオリジナル読み解き文章を作る
 *
 * 文言はすべて ja / ko 両対応（dict.ts は編集禁止のため engine 側で言語分岐する）。
 */

import {
  calcPersonalYear,
  calcPersonalMonth,
  getPersonalYearMeaning,
  getPersonalMonthMeaning,
  getYearWave,
} from "./numerology";
import { calcNineStar } from "./nine-star";
import { checkTenchusatsuYear, calcSanmeigaku } from "./sanmeigaku";
import type { CompatibilityResult } from "./compatibility";
import type { Lang } from "@/lib/i18n/dict";

export interface CurrentFortune {
  year: number;
  month: number;
  personalYear: number;
  yearSeason: string; // 今の「季節」キャッチ（種まき/実り など）
  yearSeasonIcon: string;
  yearTheme: string; // 数秘 個人年テーマ
  yearAdvice: string;
  personalMonth: number;
  monthTheme: string; // 数秘 個人月テーマ
  monthAdvice: string;
  nineStarTheme: string; // 九星 今年の傾向
  nineStarAdvice: string;
  energy: number; // 0-100（個人年の波）
  nineStarEnergy: number; // 0-100
  isTenchuYear: boolean;
  tenchuName: string;
}

/** 個人年ナンバー → 今の「季節」キャッチコピー */
const YEAR_SEASON: Record<number, { ja: string; ko: string; icon: string }> = {
  1: { ja: "種まきの季節", ko: "씨앗을 뿌리는 계절", icon: "🌱" },
  2: { ja: "育てる季節", ko: "가꾸는 계절", icon: "🌿" },
  3: { ja: "花ひらく季節", ko: "꽃피는 계절", icon: "🌸" },
  4: { ja: "土台を固める季節", ko: "토대를 다지는 계절", icon: "🧱" },
  5: { ja: "変化・冒険の季節", ko: "변화·모험의 계절", icon: "🍃" },
  6: { ja: "愛と調和の季節", ko: "사랑과 조화의 계절", icon: "💗" },
  7: { ja: "学び・充電の季節", ko: "배움·충전의 계절", icon: "📚" },
  8: { ja: "実り・収穫の季節", ko: "결실·수확의 계절", icon: "🌾" },
  9: { ja: "手放し・完成の季節", ko: "내려놓음·완성의 계절", icon: "🍂" },
};

function reduceForSeason(n: number): number {
  // マスターナンバー等は1桁に寄せて季節を引く
  while (n > 9) {
    n = String(n)
      .split("")
      .reduce((a, c) => a + Number(c), 0);
  }
  return n < 1 ? 1 : n;
}

/** 1人ぶんの「今の運勢」を計算してまとめる */
export function calcCurrentFortune(
  birthDate: string,
  date: Date = new Date(),
  lang: Lang = "ja"
): CurrentFortune {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;

  const personalYear = calcPersonalYear(birthDate, year);
  const yearMeaning = getPersonalYearMeaning(personalYear, lang);
  const personalMonth = calcPersonalMonth(birthDate, year, month);
  const monthMeaning = getPersonalMonthMeaning(personalMonth, lang);
  const nine = calcNineStar(birthDate, year, lang);
  const tenchuYear = checkTenchusatsuYear(birthDate, year, lang);
  const sanmei = calcSanmeigaku(birthDate, lang);

  const season = YEAR_SEASON[reduceForSeason(personalYear)];

  return {
    year,
    month,
    personalYear,
    yearSeason: lang === "ko" ? season.ko : season.ja,
    yearSeasonIcon: season.icon,
    yearTheme: yearMeaning.theme,
    yearAdvice: yearMeaning.advice,
    personalMonth,
    monthTheme: monthMeaning.theme,
    monthAdvice: monthMeaning.advice,
    nineStarTheme: nine.yearPosition.theme,
    nineStarAdvice: nine.yearPosition.advice,
    energy: getYearWave(personalYear),
    nineStarEnergy: nine.yearPosition.energy,
    isTenchuYear: tenchuYear.isTenchusatsu,
    tenchuName: sanmei.tenchu.name,
  };
}

export interface PairTiming {
  /** 一言サマリー（カードの見出し） */
  headline: string;
  /** 2〜3文の重なり解説 */
  body: string;
  /** 重なりの質（UIの配色に使う） */
  tone: "sync" | "complement" | "rest" | "mixed";
}

/**
 * 2人の「今の運気」がどう重なるかを言語化する。
 * self = 自分（A）、other = 相手（B）。
 */
export function comparePairTiming(
  self: CurrentFortune,
  other: CurrentFortune,
  selfName: string,
  otherName: string,
  lang: Lang = "ja"
): PairTiming {
  const ja = lang !== "ko";
  const avg = (self.energy + self.nineStarEnergy) / 2;
  const avgB = (other.energy + other.nineStarEnergy) / 2;
  const diff = Math.abs(avg - avgB);
  const bothHigh = avg >= 68 && avgB >= 68;
  const bothLow = avg <= 52 && avgB <= 52;

  // 1) どちらも天中殺年
  if (self.isTenchuYear && other.isTenchuYear) {
    return {
      tone: "rest",
      headline: ja
        ? "二人とも『整える』年"
        : "두 사람 모두 '정비하는' 해",
      body: ja
        ? `${selfName}さんも${otherName}さんも、今年は土台を整え直す時期（天中殺の年）です。大きな勝負や新規拡大より、学び・準備・関係の見直しに向くタイミング。お互い「今は充電期」と分かっていると、焦らず支え合えます。`
        : `${selfName}님도 ${otherName}님도 올해는 토대를 다시 정비하는 시기(천중살의 해)입니다. 큰 승부나 확장보다 배움·준비·관계 점검에 어울리는 때. 서로 "지금은 충전기"임을 알면 조급해하지 않고 받쳐줄 수 있어요.`,
    };
  }

  // 2) 片方だけ天中殺 → サポート関係
  if (self.isTenchuYear !== other.isTenchuYear) {
    const resting = self.isTenchuYear ? selfName : otherName;
    const active = self.isTenchuYear ? otherName : selfName;
    return {
      tone: "complement",
      headline: ja ? "支え合いが活きる時期" : "서로 받쳐주기 좋은 시기",
      body: ja
        ? `${resting}さんは今、足場を整える時期（天中殺の年）。${active}さんは動きやすい運気なので、${active}さんが前に出て、${resting}さんはサポートや準備に回ると噛み合います。役割を分けると、二人とも消耗しません。`
        : `${resting}님은 지금 발판을 정비하는 시기(천중살의 해). ${active}님은 움직이기 좋은 운이라, ${active}님이 앞에 나서고 ${resting}님은 지원·준비를 맡으면 잘 맞물립니다. 역할을 나누면 둘 다 지치지 않아요.`,
    };
  }

  // 3) 二人とも勢いのある年
  if (bothHigh) {
    return {
      tone: "sync",
      headline: ja ? "二人とも追い風の時期" : "두 사람 모두 순풍의 시기",
      body: ja
        ? `${selfName}さん（${self.yearSeason}）と${otherName}さん（${other.yearSeason}）は、どちらもエネルギーが高い年。一緒に動くと加速しやすいので、新しい挑戦や共同プロジェクトに向いています。勢いがあるぶん、無理のペース配分だけ意識して。`
        : `${selfName}님(${self.yearSeason})과 ${otherName}님(${other.yearSeason})은 둘 다 에너지가 높은 해. 함께 움직이면 가속되기 쉬워 새로운 도전이나 공동 프로젝트에 어울립니다. 기세가 있는 만큼 무리하지 않는 페이스만 신경 쓰세요.`,
    };
  }

  // 4) 二人ともペースを落とす年
  if (bothLow) {
    return {
      tone: "rest",
      headline: ja ? "二人ともペースを整える時期" : "두 사람 모두 페이스를 고르는 시기",
      body: ja
        ? `${selfName}さんと${otherName}さんは、今年はどちらも内側を充実させる運気。外へ広げるより、休息・見直し・関係を深めることに時間を使うと、来年以降の土台になります。静かな時間を一緒に過ごすと相性がいい時期です。`
        : `${selfName}님과 ${otherName}님은 올해 둘 다 내면을 채우는 운. 밖으로 넓히기보다 휴식·점검·관계 심화에 시간을 쓰면 내년 이후의 토대가 됩니다. 조용한 시간을 함께 보내기 좋은 시기예요.`,
    };
  }

  // 5) エネルギー差が大きい → 補完関係
  if (diff >= 22) {
    const high = avg >= avgB ? selfName : otherName;
    const low = avg >= avgB ? otherName : selfName;
    return {
      tone: "complement",
      headline: ja ? "活動期と充電期の組み合わせ" : "활동기와 충전기의 조합",
      body: ja
        ? `${high}さんは動ける活動期、${low}さんは力を蓄える充電期にあります。ペースが違うのは自然なこと。${high}さんがリードし、${low}さんは自分のリズムを守る——そう割り切ると、どちらも心地よく進めます。`
        : `${high}님은 움직이기 좋은 활동기, ${low}님은 힘을 모으는 충전기에 있습니다. 페이스가 다른 건 자연스러운 일. ${high}님이 이끌고 ${low}님은 자기 리듬을 지키면 둘 다 편안하게 나아갈 수 있어요.`,
    };
  }

  // 6) 同じ個人年ナンバー → 同じテーマ
  if (self.personalYear === other.personalYear) {
    return {
      tone: "sync",
      headline: ja ? "同じテーマを歩む年" : "같은 테마를 걷는 해",
      body: ja
        ? `二人とも「${self.yearTheme}」という同じテーマの年。感じていることが似ているので共感しやすく、同じ方向を向いて進めます。似すぎて刺激が少なく感じたら、あえて違う視点を持ち寄ると新鮮です。`
        : `두 사람 모두 "${self.yearTheme}"라는 같은 테마의 해. 느끼는 것이 비슷해 공감하기 쉽고 같은 방향으로 나아갈 수 있어요. 너무 비슷해 자극이 적게 느껴지면 일부러 다른 관점을 가져오면 신선합니다.`,
    };
  }

  // 7) それ以外（穏やかに噛み合う）
  return {
    tone: "mixed",
    headline: ja ? "ほどよく噛み合う時期" : "적당히 맞물리는 시기",
    body: ja
      ? `${selfName}さんは「${self.yearSeason}」、${otherName}さんは「${other.yearSeason}」。違うテーマを歩んでいるので、お互いの時期を尊重し合うとバランスが取れます。相手の「今の季節」を知っておくと、声のかけ方が変わります。`
      : `${selfName}님은 "${self.yearSeason}", ${otherName}님은 "${other.yearSeason}". 서로 다른 테마를 걷고 있으니 상대의 시기를 존중하면 균형이 잡힙니다. 상대의 "지금 계절"을 알아두면 말 거는 방식이 달라져요.`,
  };
}

/** 総合相性スコアの帯（読み解き文の導入に使う） */
function overallBand(overall: number, lang: Lang): string {
  const ja = lang !== "ko";
  if (overall >= 78)
    return ja
      ? "もともと響き合いやすい、縁の深い組み合わせです。"
      : "본래 서로 울림이 잘 맞는, 인연이 깊은 조합입니다.";
  if (overall >= 62)
    return ja
      ? "自然体で付き合える、バランスのよい関係です。"
      : "자연스럽게 지낼 수 있는 균형 잡힌 관계입니다.";
  if (overall >= 48)
    return ja
      ? "違いを少し意識すると、ぐっと深まる関係です。"
      : "차이를 조금 의식하면 훨씬 깊어지는 관계입니다.";
  return ja
    ? "違いから学び合う、成長を促し合える組み合わせです。"
    : "차이에서 서로 배우며 성장을 북돋는 조합입니다.";
}

/**
 * 相性＋今の運気から、二人へのオリジナル読み解き文章（複数段落）を作る。
 * 画面では段落ごとに分けて表示する想定で、\n\n 区切りで返す。
 */
export function buildPairReading(
  selfName: string,
  otherName: string,
  self: CurrentFortune,
  other: CurrentFortune,
  compat: CompatibilityResult,
  timing: PairTiming,
  lang: Lang = "ja"
): string {
  const ja = lang !== "ko";
  const paras: string[] = [];

  if (ja) {
    paras.push(
      `${selfName}さんと${otherName}さんの関係は、総合相性 ${compat.overall}/100。${overallBand(
        compat.overall,
        lang
      )}`
    );
    paras.push(`◈ 二人の強み\n${compat.strength}`);
    paras.push(`◈ 意識したいこと\n${compat.caution}`);
    paras.push(
      `◈ いまのタイミング\n今月のテーマは、${selfName}さんが「${self.monthTheme}」、${otherName}さんが「${other.monthTheme}」。${timing.body}`
    );
    paras.push(`◈ これからへ\n${compat.advice}`);
  } else {
    paras.push(
      `${selfName}님과 ${otherName}님의 관계는 종합 궁합 ${compat.overall}/100. ${overallBand(
        compat.overall,
        lang
      )}`
    );
    paras.push(`◈ 두 사람의 강점\n${compat.strength}`);
    paras.push(`◈ 의식하면 좋은 점\n${compat.caution}`);
    paras.push(
      `◈ 지금의 타이밍\n이번 달 테마는 ${selfName}님이 "${self.monthTheme}", ${otherName}님이 "${other.monthTheme}". ${timing.body}`
    );
    paras.push(`◈ 앞으로\n${compat.advice}`);
  }

  return paras.join("\n\n");
}
