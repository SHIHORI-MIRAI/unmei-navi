import { isTrialOnly, readTrialExpiry, TRIAL_COOKIE } from "@/lib/trial-access";
import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getLifePeriod, calcNumerology } from "@/lib/divination";
import { getAstrologyYearInfo } from "@/lib/divination/astrology";
import type { LifeEvent } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 120;

interface Body {
  transcript?: string;
  name?: string;
  birthDate?: string;
  events?: LifeEvent[];
  lang?: "ja" | "ko";
  /** ユーザーが「ここが違う」と伝えた訂正メモ（任意）。最優先で反映する */
  corrections?: string;
}

/** 有効なカテゴリ（life ページの CATEGORIES と一致させる） */
const CATEGORIES = [
  "転機",
  "仕事",
  "家族",
  "人間関係",
  "健康",
  "学び",
  "内的気づき",
  "その他",
] as const;

const EMOTION_LABEL = ["", "つらい", "モヤモヤ", "ふつう", "良い", "最高"];
const MAG_LABEL = ["", "小さな気づき", "できごと", "人生の節目"];

/** AIが取り出した構造化された出来事（1回目のパスの出力） */
interface ExtractedEvent {
  year: number;
  month?: number;
  title: string;
  category: string;
  magnitude: number;
  emotion: number;
  learning: string;
}

/** 1回目：話し言葉から「年つきの出来事」を取り出す */
const EXTRACT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    events: {
      type: "array",
      description:
        "話した内容から取り出せる出来事。西暦（または年齢→西暦に換算できるもの）が特定できるものだけ。推測で年を作らない",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          year: { type: "integer", description: "西暦。年齢で語られたら生年月日から換算" },
          month: { type: "integer", description: "月(1-12)。分かる場合のみ" },
          title: { type: "string", description: "短い見出し（15文字以内目安）" },
          category: { type: "string", enum: CATEGORIES as unknown as string[] },
          magnitude: { type: "integer", description: "1=小さな気づき 2=できごと 3=人生の節目" },
          emotion: { type: "integer", description: "1=つらい 2=モヤモヤ 3=ふつう 4=良い 5=最高" },
          learning: { type: "string", description: "そこで得た学び・気づき（任意・空可）" },
        },
        required: ["year", "title", "category", "magnitude", "emotion", "learning"],
      },
    },
  },
  required: ["events"],
} as const;

/** 2回目：星・運気を重ねた年表から「法則」と「これからのアドバイス」を読み解く */
const INTERPRET_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    overview: {
      type: "string",
      description: "話した内容全体を、あたたかく2〜4文でまとめた俯瞰",
    },
    timeline: {
      type: "array",
      description: "出来事を古い順（時系列）に並べた要約。各項目に、その時期の星・運気の読みを添える",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          when: { type: "string", description: "時期（例：2015年ごろ・32歳）" },
          title: { type: "string", description: "短い見出し" },
          detail: { type: "string", description: "そのとき何があったか（1〜2文）" },
          stars: {
            type: "string",
            description:
              "その時期の星・運気（数秘の年運／九星／土星回帰などの節目／木星の運行）と、その出来事との重なりの読み（1〜2文）",
          },
        },
        required: ["when", "title", "detail", "stars"],
      },
    },
    laws: {
      type: "array",
      description:
        "出来事と星・運気の重なりから見える『法則』＝あなたの人生に繰り返すパターン。『どんな運気のときに・どんなことが起きやすいか』を具体に。断定せず、やさしい気づきとして3〜5個",
      items: { type: "string" },
    },
    advice: {
      type: "array",
      description:
        "法則とこれからの運気をふまえた、前向きで具体的なアドバイス。大きな決断（引っ越し・結婚・出産・転職など）のタイミングの活かし方を含めて3〜4個",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          title: { type: "string", description: "アドバイスの見出し（短く）" },
          text: { type: "string", description: "具体的なアドバイス（2〜4文）" },
        },
        required: ["title", "text"],
      },
    },
  },
  required: ["overview", "timeline", "laws", "advice"],
} as const;

function clampInt(n: unknown, lo: number, hi: number, fallback: number): number {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.round(n) : fallback;
  return Math.min(hi, Math.max(lo, v));
}

export async function POST(req: NextRequest) {
  if (isTrialOnly() && !readTrialExpiry(req.cookies.get(TRIAL_COOKIE)?.value)) {
    return NextResponse.json({ ok: false, message: "体験の利用状況を確認してください。" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        code: "no_key",
        message:
          "AIまとめはまだ有効化されていません（サーバーにAPIキーが未設定です）。",
      },
      { status: 200 }
    );
  }

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "リクエストが不正です" },
      { status: 400 }
    );
  }

  const { transcript, name, birthDate, events, lang } = body;
  if (!transcript || transcript.trim().length < 10) {
    return NextResponse.json(
      { ok: false, message: "もう少し話した内容を入力してください（10文字以上）。" },
      { status: 400 }
    );
  }
  if (!birthDate) {
    return NextResponse.json(
      { ok: false, message: "生年月日が必要です（プロフィールをご登録ください）。" },
      { status: 400 }
    );
  }

  const isKo = lang === "ko";
  const l: "ja" | "ko" = isKo ? "ko" : "ja";

  // ユーザーからの訂正メモ（「2018年の出産は2016年」など）。あれば最優先で反映する。
  const correctionText = (body.corrections ?? "").trim().slice(0, 2000);
  const correctionBlock = correctionText
    ? isKo
      ? `\n\n【사용자의 정정(최우선 반영)】\n${correctionText}\n위 정정을 반드시 반영해 해당 사건의 연도·내용을 고치세요. 정정과 어긋나는 기존 추정은 버립니다.`
      : `\n\n【ユーザーからの訂正（最優先で反映）】\n${correctionText}\n上の訂正を必ず反映し、該当する出来事の年や内容を直してください。訂正と食い違う推測は捨ててください。`
    : "";
  const thisYear = new Date().getFullYear();
  const birthYear = Number(birthDate.split("-")[0]) || thisYear;

  // すでに年表にある出来事（重複提案を避けるためAIに前提として渡す）
  const known =
    Array.isArray(events) && events.length > 0
      ? events
          .slice()
          .sort((a, b) => a.year - b.year || (a.month ?? 0) - (b.month ?? 0))
          .map((e) => `- ${e.year}年：${e.title}`)
          .join("\n")
      : isKo
      ? "（아직 등록 없음）"
      : "（まだ登録なし）";

  const num = calcNumerology(birthDate);

  const client = new Anthropic({ apiKey });
  const encoder = new TextEncoder();

  // 2段処理（抽出→読み解き）の途中経過をそのまま流す NDJSON ストリーム。
  // ① 抽出が終わった時点で extracted を先に送り、クライアントは年表へ即反映できる。
  // ② 読み解きが終わったら done を送る。Anthropic 呼び出し自体は従来どおり2回で、
  //    2回の「あいだ」に途中経過を flush するだけ（＝サーバーの処理量は増えない）。
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));

      try {
    // ========== 1回目：話し言葉から「年つきの出来事」を抽出 ==========
    send({ type: "phase", phase: "extracting" });
    const extractSystem = isKo
      ? `당신은 상담자가 음성/문장으로 자유롭게 이야기한 '인생 이야기'에서, 연도를 특정할 수 있는 사건만 구조화해 뽑아내는 어시스턴트입니다. 연도가 불확실하면 넣지 않습니다(추측으로 연도를 만들지 않음). 나이로 말했다면 생년월일(${birthDate})로 서기를 환산하세요.`
      : `あなたは、相談者が音声や文章で自由に語った『人生の話』から、年が特定できる出来事だけを構造化して取り出すアシスタントです。年が不確実なものは入れません（推測で年を作らない）。年齢で語られたら生年月日（${birthDate}）から西暦に換算してください。`;

    const extractUser = isKo
      ? `【생년월일】${birthDate}（올해 약 ${thisYear - birthYear}세）\n\n【이미 연표에 있는 사건】\n${known}\n\n【이야기한 내용】\n${transcript.trim()}\n\n위에서 연도를 특정할 수 있는 사건을 뽑아 주세요(이미 있는 것과 중복 제외).${correctionBlock}`
      : `【生年月日】${birthDate}（今年で約${thisYear - birthYear}歳）\n\n【すでに年表にある出来事】\n${known}\n\n【話した内容】\n${transcript.trim()}\n\n上から、年が特定できる出来事を取り出してください（すでにある出来事とは重複させない）。${correctionBlock}`;

    const extractRes = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 4000,
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: EXTRACT_SCHEMA },
      },
      system: extractSystem,
      messages: [{ role: "user", content: extractUser }],
    });

    let extracted: ExtractedEvent[] = [];
    const exBlock = extractRes.content.find((b) => b.type === "text");
    if (exBlock && exBlock.type === "text") {
      try {
        const parsed = JSON.parse(exBlock.text) as { events?: ExtractedEvent[] };
        if (Array.isArray(parsed.events)) extracted = parsed.events;
      } catch {
        /* 抽出失敗は空のまま続行（まとめは transcript だけでも作る） */
      }
    }

    // サーバー側で値を正規化（AIの出力を信頼しすぎない）
    const cleanEvents: ExtractedEvent[] = extracted.map((e) => ({
      year: clampInt(e.year, 1900, 2100, thisYear),
      month:
        typeof e.month === "number" && e.month >= 1 && e.month <= 12
          ? e.month
          : undefined,
      title: (e.title ?? "").trim() || (isKo ? "사건" : "出来事"),
      category: (CATEGORIES as readonly string[]).includes(e.category)
        ? e.category
        : "その他",
      magnitude: clampInt(e.magnitude, 1, 3, 2),
      emotion: clampInt(e.emotion, 1, 5, 3),
      learning: (e.learning ?? "").trim(),
    }));
    cleanEvents.sort((a, b) => a.year - b.year || (a.month ?? 0) - (b.month ?? 0));

    // 抽出できた出来事を先に送る（クライアントはここで年表に即反映できる＝体感が速い）
    send({ type: "extracted", events: cleanEvents });
    send({ type: "phase", phase: "interpreting" });

    // ========== サーバーで各出来事に星・運気を重ねる ==========
    const starLines = cleanEvents
      .map((e) => {
        const per = getLifePeriod(birthDate, e.year, l);
        const astro = getAstrologyYearInfo(birthDate, e.year);
        const ms = per.milestones.map((m) => m.label).join("・") || (isKo ? "없음" : "なし");
        return [
          `- ${e.year}年${e.month ? `${e.month}月` : ""}（${per.age}歳ごろ）｜${e.title}`,
          `  分類:${e.category}／大きさ:${MAG_LABEL[e.magnitude] ?? "-"}／当時の気持ち:${EMOTION_LABEL[e.emotion] ?? "-"}`,
          e.learning ? `  本人の学び:${e.learning}` : null,
          `  その時期の星・運気→ 数秘${per.personalYear}「${per.personalYearTheme}」／九星:${per.nineStarDirection || "-"}／星の節目:${ms}／木星の運行:${astro.jupiterSign}「${astro.theme}」`,
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n");

    // これからの運気（次の5年）
    const upcoming = Array.from({ length: 5 }, (_, i) => thisYear + i)
      .map((y) => {
        const per = getLifePeriod(birthDate, y, l);
        const astro = getAstrologyYearInfo(birthDate, y);
        const ms = per.milestones.map((m) => m.label).join("・");
        return `- ${y}年（${per.age}歳）｜数秘${per.personalYear}「${per.personalYearTheme}」／九星:${per.nineStarDirection || "-"}${ms ? `／節目:${ms}` : ""}／木星:${astro.jupiterSign}`;
      })
      .join("\n");

    // ========== 2回目：星を重ねた年表から法則とアドバイスを読み解く ==========
    const interpretSystem = isKo
      ? `당신은 동양(사주·수비·구성기학)과 서양 점성술에 정통한, 따뜻하고 성실한 라이프 내비게이터입니다. 상담자가 이야기한 인생의 사건에 '그때의 별·운기'를 겹쳐 읽고, (1) 전체 요약, (2) 시간순 정리(각 사건에 별·운기의 읽기 포함), (3) 사건과 별의 겹침에서 보이는 '법칙', (4) 앞으로의 운기를 활용하는 구체적 조언을 제시합니다.
방침:
- 단순한 시간순 나열이 아니라, '어떤 운기일 때 어떤 일이 일어나기 쉬운가'라는 법칙을 별·운기와 연결해 말한다.
- 큰 결단(이사·결혼·출산·이직 등)은 그때의 별·운기를 구체적으로 읽고, 앞으로 같은 운기가 올 때의 활용법을 조언한다.
- 괴로운 일도 있는 그대로 받아들이고, 단정적 운명론·불안 조장은 쓰지 않는다('경향' '~하기 쉽다').
- 점술은 참고 정보. 선택하고 행동하는 것은 본인. 모든 출력은 한국어로.`
      : `あなたは東洋（四柱推命・数秘術・九星気学）と西洋占星術に精通した、あたたかく誠実なライフ・ナビゲーターです。相談者が語った人生の出来事に「その時期の星・運気」を重ねて読み解き、(1)全体の要約、(2)時系列の整理（各出来事に星・運気の読みを添える）、(3)出来事と星の重なりから見える『法則』、(4)これからの運気を活かす具体的なアドバイスを示します。
方針：
- ただ時系列に並べるのではなく、「どんな運気のときに・どんなことが起きやすいか」という法則を、星・運気と結びつけて言語化する。
- 大きな決断（引っ越し・結婚・出産・転職など）は、その時期の星・運気を具体的に読み、次に同じ運気が巡るときの活かし方をアドバイスする。
- つらい出来事もありのまま受け止め、断定的な運命論や不安を煽る表現は使わない（「傾向」「後押しされやすい」といった柔らかい表現で）。
- 占いは参考情報。選び、行動するのは本人。日本語で「あなた」に語りかけるように具体的に書く。`;

    const noEvents = cleanEvents.length === 0;
    const interpretUser = isKo
      ? `【상담자】${name || "（이름 미설정）"}／생년월일 ${birthDate}
【수비 라이프패스】${num.lifePathNumber}「${num.lifePathMeaning.title}」＝${num.lifePathMeaning.strength}

${noEvents ? "（연도를 특정할 수 있는 사건을 뽑지 못했습니다. 아래 이야기 내용으로 요약·법칙·조언을 부드럽게 작성해 주세요.）" : `【별·운기를 겹친 인생 연표】\n${starLines}`}

【앞으로의 운기(다음 5년)】
${upcoming}

【상담자가 이야기한 내용(원문)】
${transcript.trim()}
${correctionBlock}
위를 바탕으로 overview·timeline·laws·advice 를 작성해 주세요.`
      : `【相談者】${name || "（名称未設定）"}／生年月日 ${birthDate}
【数秘のライフパス】${num.lifePathNumber}「${num.lifePathMeaning.title}」＝${num.lifePathMeaning.strength}

${noEvents ? "（年を特定できる出来事は取り出せませんでした。下の話の内容から、要約・法則・アドバイスをやさしく書いてください。）" : `【星・運気を重ねた人生の年表】\n${starLines}`}

【これからの運気（次の5年）】
${upcoming}

【相談者が話した内容（原文）】
${transcript.trim()}
${correctionBlock}
上をふまえて、overview・timeline・laws・advice を書いてください。`;

    const interpretRes = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 8000,
      thinking: { type: "adaptive" },
      output_config: {
        effort: "high",
        format: { type: "json_schema", schema: INTERPRET_SCHEMA },
      },
      system: interpretSystem,
      messages: [{ role: "user", content: interpretUser }],
    });

    if (interpretRes.stop_reason === "refusal") {
      send({ type: "error", message: "この内容はまとめられませんでした。" });
      controller.close();
      return;
    }

    const textBlock = interpretRes.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      send({ type: "error", message: "まとめに失敗しました" });
      controller.close();
      return;
    }

    let interpreted: {
      overview?: string;
      timeline?: unknown[];
      laws?: unknown[];
      advice?: unknown[];
    };
    try {
      interpreted = JSON.parse(textBlock.text);
    } catch {
      send({ type: "error", message: "まとめ結果の解析に失敗しました" });
      controller.close();
      return;
    }

    // 年表に追加できる出来事は、正規化済みの cleanEvents をそのまま返す
    send({
      type: "done",
      summary: {
        overview: interpreted.overview ?? "",
        timeline: Array.isArray(interpreted.timeline) ? interpreted.timeline : [],
        laws: Array.isArray(interpreted.laws) ? interpreted.laws : [],
        advice: Array.isArray(interpreted.advice) ? interpreted.advice : [],
        extractedEvents: cleanEvents,
      },
    });
    controller.close();
      } catch (e) {
        console.error("[life-voice-summary] error:", e);
        const msg =
          e instanceof Anthropic.APIError
            ? `AIエラー（${e.status ?? "不明"}）。時間をおいて再度お試しください。`
            : "AI呼び出しに失敗しました。";
        send({ type: "error", message: msg });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
