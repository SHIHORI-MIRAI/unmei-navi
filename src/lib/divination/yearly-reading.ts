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
} from "./four-pillars";
import { calcDayPillar, calcYearPillar } from "./stems-branches";
import { checkTenchusatsuYear, calcSanmeigaku } from "./sanmeigaku";
import { calcTransitReading, getAstrologyYearWave } from "./astrology";
import type { HouseSystem } from "./astrology";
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
