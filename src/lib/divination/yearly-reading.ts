/**
 * 「来年のあなたの運勢」記事エンジン
 *
 * 登録した自分（または任意のプロフィール）の生年月日などから、対象年（既定は来年）の
 * 運勢を 6つの占術レイヤーから統合し、読み物（記事）として組み立てる。
 *
 *  - 魂・本質の層 : 数秘術（個人年）＋マヤ暦（年の紋章・銀河の音）
 *  - 運気・時期の層 : 四柱推命（年柱の五行）＋九星気学（年盤・吉方位）
 *  - 性格・才能の層 : 算命学（主星の活かし方・天中殺の年か）
 *  - 星の配置の層 : 西洋占星術（来年運行する星が照らす人生領域）
 *
 * `/now`（星よみ・今のあなた）と同じく、まずは日本語で提供する（トランジット文が
 * 日本語固定のため）。文章はすべて「過ごし方ガイド」としてポジティブに表現する。
 */

import {
  calcPersonalYear,
  getPersonalYearMeaning,
  getPersonalMonthMeaning,
  getYearWave,
  calcPersonalMonth,
  getPersonalMonthWave,
} from "./numerology";
import {
  calcYearlyMayan,
  getMayanYearWave,
} from "./mayan";
import {
  calcNineStar,
  getNineStarWave,
  getNineStarMonthlyWave,
} from "./nine-star";
import {
  getFourPillarsWave,
  getFourPillarsMonthWave,
  calcFourPillars,
} from "./four-pillars";
import { calcDayPillar, calcYearPillar } from "./stems-branches";
import type { FiveElementBalance } from "./stems-branches";
import { checkTenchusatsuYear, calcSanmeigaku } from "./sanmeigaku";
import { calcTransitReading, getAstrologyYearWave } from "./astrology";
import type { HouseSystem } from "./astrology";
import { getYearAuspiciousDays } from "./auspicious";
import type { YearAuspicious } from "./auspicious";
import { buildSelfManual } from "./self-manual";
import {
  directionName,
  mayanSealName,
  mayanSealKeyword,
  mayanToneName,
  mayanToneKeyword,
} from "@/lib/i18n/fortune-terms";

export interface YearlyReadingInput {
  birthDate: string;
  birthTime?: string;
  birthPlace?: string;
  birthLat?: number;
  birthLng?: number;
  name?: string;
}

export interface YearlySection {
  key: string;
  icon: string;
  layerLabel: string; // 例: 魂・本質の層
  heading: string; // 例: 来年の「本質的なテーマ」
  tags: string[]; // 小さなチップ（占術の要点）
  paragraphs: string[];
}

export interface YearlyFlow {
  monthly: number[]; // 12ヶ月の運気（0-100）
  peakMonth: number;
  bottomMonth: number;
  firstHalfAvg: number;
  secondHalfAvg: number;
  paragraphs: string[];
}

export interface YearlyReadingResult {
  year: number;
  name: string;
  energy: number; // 5占術の年運平均（0-100）
  seasonName: string;
  seasonIcon: string;
  catch: string; // 一言キャッチ
  intro: string[]; // イントロ段落
  sections: YearlySection[];
  flow: YearlyFlow;
  closing: string[]; // 結び
  isTenchuYear: boolean;
}

// --- 五行の関係 ---
type Element = "木" | "火" | "土" | "金" | "水";
const GENERATES: Record<Element, Element> = {
  木: "火", 火: "土", 土: "金", 金: "水", 水: "木",
};
const CONTROLS: Record<Element, Element> = {
  木: "土", 土: "水", 水: "火", 火: "金", 金: "木",
};

/** 個人年ナンバー → 今年の「季節」キャッチ */
const YEAR_SEASON: Record<number, { name: string; icon: string }> = {
  1: { name: "種まきの季節", icon: "🌱" },
  2: { name: "育てる季節", icon: "🌿" },
  3: { name: "花ひらく季節", icon: "🌸" },
  4: { name: "土台を固める季節", icon: "🧱" },
  5: { name: "変化・冒険の季節", icon: "🍃" },
  6: { name: "愛と調和の季節", icon: "💗" },
  7: { name: "学び・充電の季節", icon: "📚" },
  8: { name: "実り・収穫の季節", icon: "🌾" },
  9: { name: "手放し・完成の季節", icon: "🍂" },
};

/** 個人年（1-9）→ 今年をひとことで表すテーマワード（表紙用） */
const YEAR_WORD: Record<number, { word: string; sub: string }> = {
  1: { word: "はじまり", sub: "種をまき、新しく踏み出す一年" },
  2: { word: "はぐくみ", sub: "育て、人とつながる一年" },
  3: { word: "ひらく", sub: "花ひらき、自分を表現する一年" },
  4: { word: "かためる", sub: "土台を固め、積み上げる一年" },
  5: { word: "うごく", sub: "変化を楽しみ、挑戦する一年" },
  6: { word: "ととのう", sub: "愛と調和を深める一年" },
  7: { word: "みつめる", sub: "学び、内側を充電する一年" },
  8: { word: "みのる", sub: "実り・収穫を受け取る一年" },
  9: { word: "てばなす", sub: "手放し、ひとつの完成へ向かう一年" },
};

/** 個人年（1-9）→ 今年の開運アクション（一言） */
const YEAR_ACTION: Record<number, string> = {
  1: "年のはじめに「今年やりたいこと」を1つ紙に書き出す",
  2: "迷ったら、信頼できる人に相談してから動く",
  3: "気持ちや作品を、小さくでも人の目に出してみる",
  4: "続けたい習慣を1つ決めて、毎日淡々と積む",
  5: "いつもと違う道・初めての場所へ、身軽に足を運ぶ",
  6: "大切な人に「ありがとう」を言葉で伝える",
  7: "月に1冊、心が動くテーマを学ぶ時間をとる",
  8: "受け取った成果を記録し、次の種に回す",
  9: "使っていないモノ・古いこだわりを1つ手放す",
};

/** 五行 → ラッキーカラー（lucky.ts のカタカナ表記にそろえる） */
const EL_COLOR: Record<Element, { name: string; hex: string }> = {
  木: { name: "グリーン", hex: "#2ecc71" },
  火: { name: "レッド", hex: "#e74c3c" },
  土: { name: "ゴールド", hex: "#d4a843" },
  金: { name: "ホワイト", hex: "#ecf0f1" },
  水: { name: "ブルー", hex: "#3498db" },
};

/** 日主を「生じる」＝後押しする五行（用神的なラッキー五行）を返す */
function supportElementOf(dayEl: Element): Element {
  const e = (Object.keys(GENERATES) as Element[]).find((k) => GENERATES[k] === dayEl);
  return e ?? dayEl;
}

/** 箇条書き前提で句点のない定義文を、文として自然に終わらせる */
function endJa(s: string): string {
  const t = (s ?? "").trim();
  if (!t) return t;
  const last = t[t.length - 1];
  if ("。．！？!?◎♪」）)…～".includes(last)) return t;
  return t + "。";
}

function reduceToSingle(n: number): number {
  while (n > 9) {
    n = String(n)
      .split("")
      .reduce((a, c) => a + Number(c), 0);
  }
  return n < 1 ? 1 : n;
}

function energyBand(e: number): string {
  if (e >= 78) return "大きく前へ踏み出せる、勢いのある一年";
  if (e >= 62) return "自分らしいペースで着実に伸びていける一年";
  if (e >= 48) return "土台を整えながら、じっくり力を蓄える一年";
  return "内側を充実させ、次の飛躍に備える静かな一年";
}

/** 四柱推命：年柱の五行 × 日主の五行 の関係文 */
function fourPillarsRelation(yearEl: Element, dayEl: Element): string {
  if (yearEl === dayEl) {
    return `来年の${yearEl}はあなたの軸と同じ五行。自分の持ち味がそのまま力になり、ぶれずに進めます`;
  }
  if (GENERATES[yearEl] === dayEl) {
    return `来年の気（${yearEl}）があなたの${dayEl}を育てる「生じられる」配置。まわりから後押しを受けやすい追い風の年です`;
  }
  if (GENERATES[dayEl] === yearEl) {
    return `あなたの${dayEl}が来年の${yearEl}へエネルギーを注ぐ「与える」配置。発信・貢献・表現が実を結びやすい年です`;
  }
  if (CONTROLS[dayEl] === yearEl) {
    return `あなたの${dayEl}が来年の${yearEl}をコントロールする配置。主導権を握り、自分のペースで物事を動かしやすい年です`;
  }
  // yearEl controls dayEl
  return `来年の${yearEl}があなたの${dayEl}に働きかける配置。力づくより、整えながら進むほど実りが大きくなる年です`;
}

/** 来年のトランジット（木星・土星を中心に）の読み解き */
function buildAstroParagraphs(
  input: YearlyReadingInput,
  year: number,
  houseSystem: HouseSystem
): { tags: string[]; paragraphs: string[] } {
  try {
    const tr = calcTransitReading(
      input.birthDate,
      input.birthTime || undefined,
      input.birthPlace || undefined,
      new Date(year, 6, 1), // 来年の年央（ゆっくり動く星の「その年らしさ」を見る）
      { houseSystem, lat: input.birthLat, lng: input.birthLng }
    );

    const jupiter = tr.transits.find((t) => t.key === "jupiter");
    const saturn = tr.transits.find((t) => t.key === "saturn");
    const tags: string[] = [];
    const paras: string[] = [];

    if (jupiter) {
      tags.push(`木星 ${jupiter.sign.name}`);
      paras.push(
        `来年、幸運と拡大をもたらす木星は${jupiter.sign.name}をめぐり、あなたの「${jupiter.houseLabel}」（第${jupiter.house}ハウス）を照らします。この領域に関わることへ気持ちよく手を広げられる時期。チャンスは、ここから舞い込みやすくなります。`
      );
    }
    if (saturn) {
      const rx = saturn.retrograde ? "ときに立ち止まって見直しをうながしながら、" : "";
      tags.push(`土星 ${saturn.sign.name}`);
      paras.push(
        `いっぽう、努力を形にする土星は${saturn.sign.name}にあって、「${saturn.houseLabel}」（第${saturn.house}ハウス）に${rx}腰を据えた取り組みを求めます。ここは一気に、ではなく、コツコツ積み上げるほど来年以降に確かな実りとして返ってくる領域です。`
      );
    }

    // 集中している人生領域
    if (tr.houseFocus?.summary) {
      paras.push(`空全体で見ると、来年のあなたは${tr.houseFocus.summary}`);
    }

    if (paras.length === 0) {
      paras.push(
        "来年の空では、ゆっくり動く星たちがあなたの人生のテーマをやわらかく後押しします。出生時刻を登録すると、どの人生領域が照らされるかまで詳しく読めます。"
      );
    }
    return { tags, paragraphs: paras };
  } catch {
    return {
      tags: [],
      paragraphs: [
        "西洋占星術の詳しい配置を読むには、プロフィールに生年月日（できれば出生時刻・出生地）を登録してください。",
      ],
    };
  }
}

export function buildYearlyReading(
  input: YearlyReadingInput,
  year: number,
  houseSystem: HouseSystem = "placidus"
): YearlyReadingResult {
  const birth = input.birthDate;
  const name = input.name?.trim() || "あなた";

  // --- 数秘術（個人年） ---
  const personalYear = calcPersonalYear(birth, year);
  const pyMean = getPersonalYearMeaning(personalYear);
  const numWave = getYearWave(personalYear);
  const season = YEAR_SEASON[reduceToSingle(personalYear)];

  // --- マヤ暦 ---
  const mayan = calcYearlyMayan(birth, year);
  const sealName = mayanSealName(mayan.solarSeal.name, "ja");
  const sealKw = mayanSealKeyword(mayan.solarSeal.keyword, "ja");
  const toneName = mayanToneName(mayan.galacticTone.name, "ja");
  const toneKw = mayanToneKeyword(mayan.galacticTone.keyword, "ja");
  const mWave = getMayanYearWave(birth, year);

  // --- 九星気学 ---
  const nine = calcNineStar(birth, year, "ja");
  const yp = nine.yearPosition;
  const nsDir = directionName(yp.direction, "ja");
  const luckyDirs = nine.luckyDirections.map((d) => directionName(d, "ja"));
  const nsWave = getNineStarWave(birth, year);

  // --- 四柱推命 ---
  const [by, bm, bd] = birth.split("-").map(Number);
  const dayPillar = calcDayPillar(by, bm, bd);
  const yearPillar = calcYearPillar(year, 6, 15);
  const dayEl = dayPillar.stem.element as Element;
  const yearEl = yearPillar.stem.element as Element;
  const fpWave = getFourPillarsWave(birth, year);
  const fpRelation = fourPillarsRelation(yearEl, dayEl);

  // --- 算命学 ---
  const sanmei = calcSanmeigaku(birth, "ja");
  const mainStar = sanmei.mainStar;
  const tenchu = checkTenchusatsuYear(birth, year, "ja");

  // --- 西洋占星術（来年のトランジット） ---
  const astro = buildAstroParagraphs(input, year, houseSystem);
  let astroWave = 60;
  try {
    astroWave = getAstrologyYearWave(birth, year);
  } catch {
    astroWave = 60;
  }

  // --- 総合エネルギー（5占術の年運平均） ---
  const energy = Math.round((numWave + mWave + nsWave + fpWave + astroWave) / 5);

  // --- 月ごとの流れ ---
  const monthly: number[] = [];
  for (let m = 1; m <= 12; m++) {
    const pm = calcPersonalMonth(birth, year, m);
    const w =
      (getPersonalMonthWave(pm) +
        getNineStarMonthlyWave(birth, year, m) +
        getFourPillarsMonthWave(birth, year, m)) /
      3;
    monthly.push(Math.round(w));
  }
  let peakMonth = 1;
  let bottomMonth = 1;
  monthly.forEach((w, i) => {
    if (w > monthly[peakMonth - 1]) peakMonth = i + 1;
    if (w < monthly[bottomMonth - 1]) bottomMonth = i + 1;
  });
  const firstHalfAvg = Math.round(monthly.slice(0, 6).reduce((a, b) => a + b, 0) / 6);
  const secondHalfAvg = Math.round(monthly.slice(6).reduce((a, b) => a + b, 0) / 6);

  // ====== 文章の組み立て ======

  // イントロ
  const intro: string[] = [];
  intro.push(
    `${year}年、${name}は${season.icon}「${season.name}」を迎えます。数秘・マヤ暦・九星気学・四柱推命・算命学・西洋占星術——${name}のすべての星を重ね合わせて読むと、来年は総合エネルギー${energy}/100、${energyBand(energy)}になりそうです。`
  );
  intro.push(
    tenchu.isTenchusatsu
      ? `来年は算命学でいう「整える年（${tenchu.group}）」にあたります。新しいことを一気に広げるより、学び・見直し・土台づくりに力を注ぐと、運気がすっと整っていく一年です。焦らなくて大丈夫。`
      : `大きな流れとしては、${pyMean.theme}がテーマの年。無理に合わせにいかなくても、${name}の自然なリズムで進めるほど運が味方してくれます。`
  );

  const sections: YearlySection[] = [];

  // 魂・本質の層（数秘＋マヤ）
  sections.push({
    key: "soul",
    icon: "☽",
    layerLabel: "魂・本質の層",
    heading: "来年の、本質的なテーマ",
    tags: [`個人年 ${personalYear}`, `紋章 ${sealName}`, `音 ${toneName}`],
    paragraphs: [
      `数秘術では、来年のあなたは「個人年 ${personalYear}＝${pyMean.theme}」。${endJa(pyMean.advice)}`,
      `マヤ暦では、来年のテーマ紋章は「${sealName}（${sealKw}）」、流れをつくる銀河の音は「${toneName}－${toneKw}」。${sealKw}を意識して過ごすと、来年という一年の意味がくっきりしてきます。`,
      `この二つが示すのは、来年あなたの内側で育つ“本当のテーマ”。表面の忙しさに流されず、ここに立ち返ると迷いが減ります。`,
    ],
  });

  // 運気・時期の層（四柱＋九星）
  const nsParas: string[] = [
    `四柱推命で来年（${yearPillar.kanshi}年）を見ると、${fpRelation}。年運の勢いは${fpWave}/100です。`,
    `九星気学では、来年のあなたの年盤は「${nsDir}」の位置。${endJa(yp.theme)}${endJa(yp.advice)}`,
  ];
  if (luckyDirs.length > 0) {
    nsParas.push(`方位を活かすなら、来年の吉方位は「${luckyDirs.join("・")}」。引っ越し・旅行・大事な場所選びの参考にしてみてください。`);
  }
  sections.push({
    key: "timing",
    icon: "◈",
    layerLabel: "運気・時期の層",
    heading: "来年の、動き方と時期の活かし方",
    tags: [`${yearPillar.kanshi}年`, `年盤 ${nsDir}`, `勢い ${fpWave}`],
    paragraphs: nsParas,
  });

  // 性格・才能の層（算命学）
  const sanParas: string[] = [];
  sanParas.push(
    `算命学であなたの中心にある主星は「${mainStar.name}」。${mainStar.personality}。この${mainStar.strength}こそ、来年いちばん頼りになる武器です。`
  );
  sanParas.push(
    tenchu.isTenchusatsu
      ? `来年は「整える年（${tenchu.group}／${tenchu.yearBranch}年）」。${mainStar.name}の力は、外へ広げるより“磨く・育てる”方向に使うと生きます。学び直し、関係の手入れ、健康づくりに向けると、明けた後に大きく花ひらきます。`
      : `来年は天中殺にあたらない、追い風の流れ。${mainStar.name}の持ち味を遠慮なく前へ出していける年です。「らしさ」を隠さず出すことが、そのまま運を開きます。`
  );
  sections.push({
    key: "talent",
    icon: "✦",
    layerLabel: "性格・才能の層",
    heading: "来年、いちばん活きる“あなたの才能”",
    tags: [`主星 ${mainStar.name}`, mainStar.keyword, tenchu.isTenchusatsu ? "整える年" : "追い風"],
    paragraphs: sanParas,
  });

  // 星の配置の層（西洋占星術）
  sections.push({
    key: "astro",
    icon: "☆",
    layerLabel: "星の配置の層",
    heading: "来年、星が照らす人生の領域",
    tags: astro.tags,
    paragraphs: astro.paragraphs,
  });

  // 時期の流れ
  const flowParas: string[] = [];
  flowParas.push(
    firstHalfAvg >= secondHalfAvg + 6
      ? `来年は前半（上半期 平均${firstHalfAvg}）に勢いが集まり、後半（下半期 平均${secondHalfAvg}）は整えの時間になりそう。やりたいことは早めに動き出すのが吉です。`
      : secondHalfAvg >= firstHalfAvg + 6
      ? `来年は後半（下半期 平均${secondHalfAvg}）にかけてぐんぐん伸びていく流れ。前半（上半期 平均${firstHalfAvg}）は助走と準備にあて、焦らず仕込む時期です。`
      : `来年は前半（平均${firstHalfAvg}）・後半（平均${secondHalfAvg}）ともに大きな波はなく、一年を通して安定した流れ。コツコツ続けたことがしっかり積み上がります。`
  );
  flowParas.push(
    `運気のピークは${peakMonth}月（${monthly[peakMonth - 1]}/100）。ここぞという勝負・発表・スタートはこの前後に合わせると追い風に乗れます。いっぽう${bottomMonth}月（${monthly[bottomMonth - 1]}/100）は充電の月。無理に攻めず、休息と見直しにあてると、次の波にきれいに乗れます。`
  );
  const flow: YearlyFlow = {
    monthly,
    peakMonth,
    bottomMonth,
    firstHalfAvg,
    secondHalfAvg,
    paragraphs: flowParas,
  };

  // 結び
  const closing: string[] = [];
  closing.push(
    `まとめると、${year}年の${name}は「${season.name}」。${
      tenchu.isTenchusatsu
        ? "整えることが、そのまま次の飛躍の準備になる一年"
        : `${pyMean.theme}を軸に、${mainStar.strength}を活かして進む一年`
    }です。`
  );
  closing.push(
    `${peakMonth}月のピークを一つの目印に、${name}のリズムで一歩ずつ。来年のあなたが、あなたらしく輝けますように。`
  );

  return {
    year,
    name,
    energy,
    seasonName: season.name,
    seasonIcon: season.icon,
    catch: `${season.icon} ${season.name}｜総合 ${energy}/100`,
    intro,
    sections,
    flow,
    closing,
    isTenchuYear: tenchu.isTenchusatsu,
  };
}

// =====================================================================
//  有料・詳細版「来年の取扱説明書」
//  無料版 /next-year より踏み込み、12ヶ月の過ごし方・テーマ別深掘り
//  （仕事／お金／人間関係／健康）・行動プラン・命式の根拠までまとめる。
//  方式はルールベース（API不要・即生成・印刷可）。
// =====================================================================

export interface YearlyManualMonth {
  month: number;
  energy: number;
  personalMonth: number;
  theme: string;
  spend: string; // 過ごし方
  caution: string; // 注意点
  tag: "勝負" | "整え" | "通常";
}

export interface YearlyManualTheme {
  key: "work" | "money" | "relationship" | "health";
  icon: string;
  title: string;
  paragraphs: string[];
  evidence: string; // この読みの根拠（命式・配置）
}

export interface YearLucky {
  color: { name: string; hex: string };
  number: number;
  directions: string[];
  keyword: string; // 今年の開運キーワード
  action: string; // 今年の開運アクション（一言）
}

/** あなたのトリセツ（家電の取扱説明書風・人物ベースで安定） */
export interface YearlyToriSetsu {
  catchphrase: string; // ひとことの自己紹介（〜タイプ）
  strengths: { source: string; text: string }[]; // 特長（占術ごとの強み）
  usage: string[]; // 正しい使い方（力を発揮する条件）
  avoid: string[]; // ご注意（消耗を避ける）
  troubleshooting: { symptom: string; action: string }[]; // 故障かな？と思ったら
  forOthers: string; // 周りの人へ（こう接してもらえると◎）
  charge: {
    color: string;
    colorHex: string;
    number: number;
    directions: string[];
    moonPhase: string;
    moonEmoji: string;
    favorableElement: string;
  }; // お手入れ（元気の回復法）
}

export interface YearlyManualResult {
  year: number;
  name: string;
  energy: number;
  seasonName: string;
  seasonIcon: string;
  isTenchuYear: boolean;
  peakMonth: number;
  bottomMonth: number;
  themeWord: string; // 今年をひとことで（表紙の主役）
  themeWordSub: string; // テーマワードの補足
  yearLucky: YearLucky; // 今年のラッキー早見表
  auspicious: YearAuspicious; // 今年の開運日カレンダー（共通）
  fiveElements: FiveElementBalance; // 五行バランス（レーダー用）
  favorableElement: string; // 用神（喜ぶ五行）
  toriSetsu: YearlyToriSetsu; // あなたのトリセツ（性格・強み）
  overview: string[]; // 全体像（占術をまたいだ読み解き）
  evidence: { label: string; value: string }[]; // 来年のあなたの命式・配置
  months: YearlyManualMonth[];
  themes: YearlyManualTheme[];
  actionPlan: { icon: string; title: string; body: string }[];
  closing: string[];
}

interface TransitFacts {
  jupiter?: { sign: string; house: number; houseLabel: string; retro: boolean };
  saturn?: { sign: string; house: number; houseLabel: string; retro: boolean };
  focusSummary: string;
  topLabels: string[];
  hasTime: boolean;
}

function getYearTransitFacts(
  input: YearlyReadingInput,
  year: number,
  houseSystem: HouseSystem
): TransitFacts {
  try {
    const tr = calcTransitReading(
      input.birthDate,
      input.birthTime || undefined,
      input.birthPlace || undefined,
      new Date(year, 6, 1),
      { houseSystem, lat: input.birthLat, lng: input.birthLng }
    );
    const j = tr.transits.find((t) => t.key === "jupiter");
    const s = tr.transits.find((t) => t.key === "saturn");
    return {
      jupiter: j
        ? { sign: j.sign.name, house: j.house, houseLabel: j.houseLabel, retro: j.retrograde }
        : undefined,
      saturn: s
        ? { sign: s.sign.name, house: s.house, houseLabel: s.houseLabel, retro: s.retrograde }
        : undefined,
      focusSummary: tr.houseFocus?.summary ?? "",
      topLabels: (tr.houseFocus?.byHouse ?? [])
        .filter((h) => tr.houseFocus.topHouses.includes(h.house))
        .map((h) => h.label),
      hasTime: Boolean(input.birthTime),
    };
  } catch {
    return { focusSummary: "", topLabels: [], hasTime: false };
  }
}

/** 月の運気タグ（勝負/整え/通常）とひとこと */
function monthSpend(energy: number, advice: string): string {
  if (energy >= 68) return `攻めどき。${endJa(advice)}まわりに追い風が吹くので、動いた分だけ返ってきます。`;
  if (energy <= 48) return `整えどき。${endJa(advice)}無理に広げず、休息・見直し・仕込みに充てると来月以降が楽になります。`;
  return `平常運転の月。${endJa(advice)}焦らず、やるべきことを淡々と。`;
}

/** テーマ別の深掘り（根拠つき） */
function buildThemes(args: {
  personalYear: number;
  pyTheme: string;
  energy: number;
  fpWave: number;
  fpRelation: string;
  yearKanshi: string;
  nsDir: string;
  luckyDirs: string[];
  mainStarName: string;
  mainStarStrength: string;
  toneName: string;
  toneKw: string;
  isTenchu: boolean;
  tenchuGroup: string;
  peakMonth: number;
  bottomMonth: number;
  transit: TransitFacts;
}): YearlyManualTheme[] {
  const a = args;
  const jh = a.transit.jupiter;
  const sh = a.transit.saturn;
  const moneyYear =
    a.personalYear === 8
      ? "数秘の個人年8は“実り・収穫”の年。これまでの積み上げが金銭という形になりやすい追い風です"
      : a.personalYear === 4
      ? "数秘の個人年4は“土台づくり”の年。派手な大儲けより、堅実に基盤を固めるとお金が安定します"
      : a.personalYear === 5
      ? "数秘の個人年5は“変化”の年。収入源や使い方が動きやすいので、守りと攻めのメリハリを"
      : "数秘の流れから見ると、来年は無理な勝負より、入りと出のバランスを整えると安定します";
  const relYear =
    a.personalYear === 6
      ? "数秘の個人年6は“愛と調和”の年。家族・パートナー・身近な人との縁が深まりやすい一年です"
      : a.personalYear === 2
      ? "数秘の個人年2は“協力”の年。一人で抱えるより、人と組むことで道がひらきます"
      : a.personalYear === 1
      ? "数秘の個人年1は“始まり”の年。新しい出会い・新しい関係のスタートに向く一年です"
      : "数秘の流れから見ると、来年は深く狭くより、心地よい距離感を大切にすると関係が整います";

  return [
    {
      key: "work",
      icon: "💼",
      title: "仕事・キャリア",
      paragraphs: [
        `来年の仕事運は、四柱推命の年運（${a.yearKanshi}年・勢い${a.fpWave}/100）と九星の年盤「${a.nsDir}」から読みます。${endJa(a.fpRelation)}`,
        a.energy >= 65
          ? `全体のエネルギーも高め。昇進・転職・独立・新規事業など「動く」判断に向く年です。とくに${a.peakMonth}月前後は追い風。勝負手はここに寄せると通りやすくなります。`
          : a.isTenchu
          ? `ただし算命学では「整える年（${a.tenchuGroup}）」。大きな転職・独立の新規スタートより、今の場所でスキルを磨き、人脈と実績を整える方が、明けてから大きく花ひらきます。`
          : `派手な拡大より、${a.mainStarStrength}を活かして足場を固める年。${a.peakMonth}月の高まりを一つの節目に、一歩ずつ実績を積むと確実です。`,
        jh
          ? `西洋占星術では、拡大の星・木星があなたの「${jh.houseLabel}」（第${jh.house}ハウス）を照らします。${
              jh.house === 10 || jh.house === 6 || jh.house === 2
                ? "仕事・社会的な立場に直接追い風が吹く配置。チャンスを遠慮なく受け取って。"
                : "仕事そのものより、ここが充実すると巡り巡って働き方が好転していく配置です。"
            }`
          : "",
      ].filter(Boolean),
      evidence: `根拠：四柱 ${a.yearKanshi}年（${a.fpRelation.replace(/。.*$/, "")}）／九星 年盤${a.nsDir}／算命 主星${a.mainStarName}${a.isTenchu ? "・天中殺の年" : ""}${jh ? `／木星 第${jh.house}ハウス` : ""}`,
    },
    {
      key: "money",
      icon: "💰",
      title: "お金",
      paragraphs: [
        `${endJa(moneyYear)}`,
        `大きな契約・投資・買い物は、勢いの高まる${a.peakMonth}月前後に合わせると判断がぶれにくく、逆に${a.bottomMonth}月（充電月）は守りに徹すると安心です。${
          a.isTenchu
            ? "天中殺の年は、新規の大きな借り入れ・保証・連帯といった“広げる系”のお金ごとは慎重に。整えと貯えに向く年です。"
            : "入ってくる流れを活かしつつ、使うより“貯める・整える”を少し意識すると、来年以降の土台になります。"
        }`,
        sh
          ? `土星が「${sh.houseLabel}」（第${sh.house}ハウス）にあるので、${
              sh.house === 2 || sh.house === 8
                ? "お金そのものに“きちんと向き合う”年。家計・資産の見直し、固定費の整理が効きます。"
                : "この領域を地道に整えることが、結果的にお金の安定につながります。"
            }`
          : "",
      ].filter(Boolean),
      evidence: `根拠：数秘 個人年${a.personalYear}／総合エネルギー${a.energy}／勝負月${a.peakMonth}・充電月${a.bottomMonth}${a.isTenchu ? "／天中殺の年" : ""}${sh ? `／土星 第${sh.house}ハウス` : ""}`,
    },
    {
      key: "relationship",
      icon: "🤝",
      title: "人間関係・縁",
      paragraphs: [
        `${endJa(relYear)}マヤ暦の銀河の音「${a.toneName}－${a.toneKw}」のリズムも、人との関わり方の“らしさ”を後押しします。`,
        a.luckyDirs.length > 0
          ? `新しい縁・良い出会いは、九星の吉方位「${a.luckyDirs.join("・")}」の方角や場所から来やすい年。引っ越し・旅行・よく行く場所選びで意識すると、人の縁が動きます。`
          : `来年は、自分から心地よい距離で手を伸ばすほど、縁がやわらかく広がります。`,
        `${a.mainStarName}の持ち味（${a.mainStarStrength}）は、人間関係でもあなたの魅力。無理に合わせるより、それを自然に出すことが、合う人を引き寄せる一番の近道です。`,
      ],
      evidence: `根拠：数秘 個人年${a.personalYear}／マヤ 音「${a.toneName}」／九星 吉方位${a.luckyDirs.join("・") || "—"}／算命 主星${a.mainStarName}`,
    },
    {
      key: "health",
      icon: "🌿",
      title: "健康・心身",
      paragraphs: [
        a.isTenchu
          ? `算命学では来年は「整える年（${a.tenchuGroup}）」。心身にとっても“メンテナンスの一年”です。頑張りすぎを緩め、睡眠・食事・体のケアを整えると、明けてからの飛躍の土台になります。`
          : `全体のエネルギーは${a.energy}/100。${
              a.energy >= 65
                ? "活動量が上がりやすいぶん、動きすぎによる疲れに注意。攻めと休みのメリハリが健康のカギです。"
                : "内側を充実させる流れ。無理に飛ばさず、心と体を整えることが、来年いちばんの投資になります。"
            }`,
        `とくに${a.bottomMonth}月（充電月）は、意識して休む・立ち止まる時間を。ここで無理をしないことが、一年を通した体調の安定につながります。`,
        sh && (sh.house === 6 || sh.house === 1 || sh.house === 12)
          ? `西洋占星術でも、土星が「${sh.houseLabel}」（第${sh.house}ハウス）にあり、生活習慣・体のリズムを“地道に整える”ことを後押ししています。新しい習慣を一つ、無理なく続けてみて。`
          : `生活のリズムを一つ整えるなら来年が好機。小さな習慣こそ、一年かけて確かな力になります。`,
      ].filter(Boolean),
      evidence: `根拠：算命 ${a.isTenchu ? `天中殺の年（${a.tenchuGroup}）` : "通常年"}／総合エネルギー${a.energy}／充電月${a.bottomMonth}${sh ? `／土星 第${sh.house}ハウス` : ""}`,
    },
  ];
}

export function buildYearlyManual(
  input: YearlyReadingInput,
  year: number,
  houseSystem: HouseSystem = "placidus"
): YearlyManualResult {
  const birth = input.birthDate;
  const name = input.name?.trim() || "あなた";

  // 基本データ
  const personalYear = calcPersonalYear(birth, year);
  const pyMean = getPersonalYearMeaning(personalYear);
  const numWave = getYearWave(personalYear);
  const season = YEAR_SEASON[reduceToSingle(personalYear)];

  const mayan = calcYearlyMayan(birth, year);
  const sealName = mayanSealName(mayan.solarSeal.name, "ja");
  const sealKw = mayanSealKeyword(mayan.solarSeal.keyword, "ja");
  const toneName = mayanToneName(mayan.galacticTone.name, "ja");
  const toneKw = mayanToneKeyword(mayan.galacticTone.keyword, "ja");
  const mWave = getMayanYearWave(birth, year);

  const nine = calcNineStar(birth, year, "ja");
  const nsDir = directionName(nine.yearPosition.direction, "ja");
  const luckyDirs = nine.luckyDirections.map((d) => directionName(d, "ja"));
  const nsWave = getNineStarWave(birth, year);

  const [by, bm, bd] = birth.split("-").map(Number);
  const dayPillar = calcDayPillar(by, bm, bd);
  const yearPillar = calcYearPillar(year, 6, 15);
  const dayEl = dayPillar.stem.element as Element;
  const yearEl = yearPillar.stem.element as Element;
  const fpWave = getFourPillarsWave(birth, year);
  const fpRelation = fourPillarsRelation(yearEl, dayEl);

  const sanmei = calcSanmeigaku(birth, "ja");
  const mainStar = sanmei.mainStar;
  const tenchu = checkTenchusatsuYear(birth, year, "ja");

  const transit = getYearTransitFacts(input, year, houseSystem);
  let astroWave = 60;
  try {
    astroWave = getAstrologyYearWave(birth, year);
  } catch {
    astroWave = 60;
  }

  const energy = Math.round((numWave + mWave + nsWave + fpWave + astroWave) / 5);

  // 12ヶ月
  const monthlyWave: number[] = [];
  for (let m = 1; m <= 12; m++) {
    const pm = calcPersonalMonth(birth, year, m);
    const w =
      (getPersonalMonthWave(pm) +
        getNineStarMonthlyWave(birth, year, m) +
        getFourPillarsMonthWave(birth, year, m)) /
      3;
    monthlyWave.push(Math.round(w));
  }
  let peakMonth = 1;
  let bottomMonth = 1;
  monthlyWave.forEach((w, i) => {
    if (w > monthlyWave[peakMonth - 1]) peakMonth = i + 1;
    if (w < monthlyWave[bottomMonth - 1]) bottomMonth = i + 1;
  });

  const months: YearlyManualMonth[] = monthlyWave.map((w, i) => {
    const m = i + 1;
    const pm = calcPersonalMonth(birth, year, m);
    const mean = getPersonalMonthMeaning(pm);
    const tag: YearlyManualMonth["tag"] =
      m === peakMonth ? "勝負" : m === bottomMonth ? "整え" : w >= 68 ? "勝負" : w <= 48 ? "整え" : "通常";
    return {
      month: m,
      energy: w,
      personalMonth: pm,
      theme: mean.theme,
      spend: monthSpend(w, mean.advice),
      caution: endJa(mean.caution),
      tag,
    };
  });

  // 全体像（占術をまたいだ読み解き）
  const overview: string[] = [];
  overview.push(
    `${year}年、${name}が迎えるのは${season.icon}「${season.name}」。数秘・マヤ暦・九星気学・四柱推命・算命学・西洋占星術の6つをすべて重ねると、来年の総合エネルギーは${energy}/100、${energyBand(energy)}と読めます。`
  );
  if (tenchu.isTenchusatsu && transit.saturn) {
    overview.push(
      `注目したいのは、算命学の「整える年（${tenchu.group}）」と、西洋占星術で土星が「${transit.saturn.houseLabel}」（第${transit.saturn.house}ハウス）に腰を据える配置が重なっていること。東西の占いがそろって「来年は“広げる”より“整える・固める”year」と告げています。ここで土台を整えた分だけ、その先が大きく伸びます。`
    );
  } else if (energy >= 65 && transit.jupiter) {
    overview.push(
      `数秘・九星・四柱の勢いが高めなところに、西洋占星術の木星が「${transit.jupiter.houseLabel}」（第${transit.jupiter.house}ハウス）を照らす配置が重なります。複数の占いがそろって「来年は動いていい年」と示しているので、やりたいことには遠慮なく手を伸ばして大丈夫です。`
    );
  } else {
    overview.push(
      `大きなテーマは数秘の「${pyMean.theme}」。そこへ九星の年盤「${nsDir}」、算命学の主星「${mainStar.name}」の持ち味が重なります。来年のあなたらしさは、この組み合わせの中にあります。`
    );
  }
  overview.push(
    `一年の山は${peakMonth}月（${monthlyWave[peakMonth - 1]}/100）、充電どきは${bottomMonth}月（${monthlyWave[bottomMonth - 1]}/100）。このリズムを頭の隅に置いておくと、頑張りどきと休みどきを間違えません。`
  );

  // 命式・配置の根拠一覧
  const evidence: { label: string; value: string }[] = [
    { label: "数秘（個人年）", value: `${personalYear}｜${pyMean.theme}` },
    { label: "マヤ暦", value: `紋章 ${sealName}（${sealKw}）／音 ${toneName}（${toneKw}）` },
    { label: "九星気学", value: `年盤 ${nsDir}／吉方位 ${luckyDirs.join("・") || "—"}` },
    { label: "四柱推命", value: `${yearPillar.kanshi}年（${yearEl}）× 日主${dayPillar.stem.name}（${dayEl}）／勢い ${fpWave}` },
    {
      label: "算命学",
      value: `主星 ${mainStar.name}（${mainStar.keyword}）${tenchu.isTenchusatsu ? `／天中殺の年（${tenchu.group}）` : "／天中殺ではない年"}`,
    },
    {
      label: "西洋占星術",
      value: [
        transit.jupiter ? `木星 ${transit.jupiter.sign}・第${transit.jupiter.house}H` : "",
        transit.saturn ? `土星 ${transit.saturn.sign}・第${transit.saturn.house}H` : "",
        transit.hasTime ? "" : "（出生時刻の登録でハウス精度UP）",
      ]
        .filter(Boolean)
        .join("／"),
    },
  ];

  // テーマ別
  const themes = buildThemes({
    personalYear,
    pyTheme: pyMean.theme,
    energy,
    fpWave,
    fpRelation,
    yearKanshi: yearPillar.kanshi,
    nsDir,
    luckyDirs,
    mainStarName: mainStar.name,
    mainStarStrength: mainStar.strength,
    toneName,
    toneKw,
    isTenchu: tenchu.isTenchusatsu,
    tenchuGroup: tenchu.group,
    peakMonth,
    bottomMonth,
    transit,
  });

  // 行動プラン
  const actionPlan: { icon: string; title: string; body: string }[] = [
    {
      icon: "🚀",
      title: `勝負は ${peakMonth}月`,
      body: `一年で最も勢いが高まる${peakMonth}月（${monthlyWave[peakMonth - 1]}/100）前後に、大事な決断・発表・スタートを寄せましょう。追い風に乗れます。`,
    },
    {
      icon: "🌙",
      title: `${bottomMonth}月は充電`,
      body: `${bottomMonth}月（${monthlyWave[bottomMonth - 1]}/100）は無理に攻めず、休息・見直し・仕込みに。ここで整えると、次の波にきれいに乗れます。`,
    },
    {
      icon: "🧭",
      title: luckyDirs.length > 0 ? `吉方位：${luckyDirs.join("・")}` : "方位を味方に",
      body:
        luckyDirs.length > 0
          ? `引っ越し・旅行・大事な場所選びは、九星の吉方位「${luckyDirs.join("・")}」を意識すると運が動きます。`
          : `遠出や場所選びのときは、気持ちが晴れる方角を選ぶと◎。`,
    },
    {
      icon: tenchu.isTenchusatsu ? "🛠" : "✨",
      title: tenchu.isTenchusatsu ? "テーマは“整える”" : "テーマは“らしさを出す”",
      body: tenchu.isTenchusatsu
        ? `算命学の整える年。新規拡大より、学び直し・関係の手入れ・健康づくりに力を注ぐと、明けてから大きく花ひらきます。`
        : `追い風の年。${mainStar.name}の持ち味（${mainStar.strength}）を遠慮なく前へ。らしさを出すことが、そのまま運を開きます。`,
    },
  ];

  // ① 今年のテーマワード
  const yw = YEAR_WORD[reduceToSingle(personalYear)] ?? YEAR_WORD[1];

  // ③ 今年のラッキー早見表
  const supportEl = supportElementOf(dayEl);
  const yearLucky: YearLucky = {
    color: EL_COLOR[supportEl],
    number: reduceToSingle(personalYear),
    directions: luckyDirs,
    keyword: sealKw,
    action: YEAR_ACTION[reduceToSingle(personalYear)] ?? YEAR_ACTION[1],
  };

  // ② 今年の開運日カレンダー（共通）
  const auspicious = getYearAuspiciousDays(year);

  // 五行バランス＋用神（五行レーダー用）
  const fp = calcFourPillars(birth, input.birthTime || undefined);
  const fiveElements = fp.fiveElements;
  const favorableElement = fp.favorableElement.element;

  // あなたのトリセツ（人物ベース・家電の取説風）
  const self = buildSelfManual(birth, input.birthTime || "", new Date(year, 0, 1), "ja");
  const toriSetsu: YearlyToriSetsu = {
    catchphrase: self.spec.catchphrase,
    strengths: self.strengths.slice(0, 4),
    usage: self.usage.slice(0, 4),
    avoid: self.avoid.slice(0, 3),
    troubleshooting: self.troubleshooting.slice(0, 3),
    forOthers: self.forOthers,
    charge: {
      color: self.charge.color,
      colorHex: self.charge.colorHex,
      number: self.charge.number,
      directions: self.charge.luckyDirections,
      moonPhase: self.charge.moonPhase,
      moonEmoji: self.charge.moonEmoji,
      favorableElement: self.charge.favorableElement,
    },
  };

  // 本文は「来年」固定で書かれているので、対象年が今年／他の年のときは
  // 相対語を合わせる（無料版エンジン buildYearlyReading には影響しない）。
  const nowY = new Date().getFullYear();
  const refYear = year === nowY ? "今年" : year === nowY + 1 ? "来年" : `${year}年`;

  // 結び
  const closing: string[] = [
    `${year}年の${name}は「${season.name}」。${
      tenchu.isTenchusatsu
        ? "整えることが、そのまま次の飛躍の準備になる一年"
        : `${pyMean.theme}を軸に、${mainStar.strength}を活かして進む一年`
    }です。`,
    `この取扱説明書は、迷ったときに開く“一年の地図”として使ってください。${peakMonth}月のピークを目印に、${name}のリズムで一歩ずつ。${year}年のあなたが、あなたらしく輝けますように。`,
  ];

  // 対象年が「来年」でないときは、本文中の「来年」を対象年の相対語に置き換える。
  if (refYear !== "来年") {
    const rep = (s: string) => s.replace(/来年以降/g, "これから").replace(/来年/g, refYear);
    for (let i = 0; i < overview.length; i++) overview[i] = rep(overview[i]);
    for (let i = 0; i < closing.length; i++) closing[i] = rep(closing[i]);
    for (const e of evidence) e.value = rep(e.value);
    for (const m of months) {
      m.theme = rep(m.theme);
      m.spend = rep(m.spend);
      m.caution = rep(m.caution);
    }
    for (const t of themes) {
      t.title = rep(t.title);
      t.evidence = rep(t.evidence);
      t.paragraphs = t.paragraphs.map(rep);
    }
    for (const a of actionPlan) {
      a.title = rep(a.title);
      a.body = rep(a.body);
    }
  }

  return {
    year,
    name,
    energy,
    seasonName: season.name,
    seasonIcon: season.icon,
    isTenchuYear: tenchu.isTenchusatsu,
    peakMonth,
    bottomMonth,
    themeWord: yw.word,
    themeWordSub: yw.sub,
    yearLucky,
    auspicious,
    fiveElements,
    favorableElement,
    toriSetsu,
    overview,
    evidence,
    months,
    themes,
    actionPlan,
    closing,
  };
}
