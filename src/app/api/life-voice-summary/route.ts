import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getLifePeriod, calcNumerology } from "@/lib/divination";
import type { LifeEvent } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 120;

interface Body {
  transcript?: string;
  name?: string;
  birthDate?: string;
  events?: LifeEvent[];
  lang?: "ja" | "ko";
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

/** 話し言葉→「時系列まとめ＋法則＋出来事候補」を構造化出力で受け取る */
const SUMMARY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    overview: {
      type: "string",
      description: "話した内容全体を、あたたかく2〜4文でまとめた俯瞰",
    },
    timeline: {
      type: "array",
      description: "話した出来事を古い順（時系列）に並べた要約",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          when: {
            type: "string",
            description: "時期の表現（例：2015年ごろ／20代前半／子どものころ）",
          },
          title: { type: "string", description: "短い見出し（15文字以内目安）" },
          detail: { type: "string", description: "そのとき何があったか（1〜2文）" },
        },
        required: ["when", "title", "detail"],
      },
    },
    laws: {
      type: "array",
      description:
        "話の全体から見える『法則』＝繰り返すパターンや、その人なりの行動・感情の傾向。断定せず、やさしい気づきとして3〜5個",
      items: { type: "string" },
    },
    extractedEvents: {
      type: "array",
      description:
        "年表（棚卸し）に追加できる構造化された出来事。年が特定できたものだけ。推測で年を作らない",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          year: { type: "integer", description: "西暦。話から特定できる場合のみ" },
          month: { type: "integer", description: "月(1-12)。分かる場合のみ" },
          title: { type: "string" },
          category: { type: "string", enum: CATEGORIES as unknown as string[] },
          magnitude: {
            type: "integer",
            description: "1=小さな気づき, 2=できごと, 3=人生の節目",
          },
          emotion: {
            type: "integer",
            description: "当時の気持ち 1=つらい 2=モヤモヤ 3=ふつう 4=良い 5=最高",
          },
          learning: { type: "string", description: "そこで得た学び・気づき（任意）" },
        },
        required: ["year", "title", "category", "magnitude", "emotion", "learning"],
      },
    },
  },
  required: ["overview", "timeline", "laws", "extractedEvents"],
} as const;

export async function POST(req: NextRequest) {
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

  const isKo = lang === "ko";
  const thisYear = new Date().getFullYear();

  // すでに年表にある出来事（重複して提案しないよう、AIに前提として渡す）
  const known =
    Array.isArray(events) && events.length > 0
      ? events
          .slice()
          .sort((a, b) => a.year - b.year || (a.month ?? 0) - (b.month ?? 0))
          .map((e) => `- ${e.year}年：${e.title}`)
          .join("\n")
      : "（まだ登録なし）";

  // 生年月日が分かれば、年→年齢の変換ヒントを添える
  let ageHint = "";
  if (birthDate) {
    try {
      const num = calcNumerology(birthDate);
      const per = getLifePeriod(birthDate, thisYear);
      ageHint = `【参考】生年月日 ${birthDate}（今年で約${per.age}歳）／数秘のライフパス ${num.lifePathNumber}「${num.lifePathMeaning.title}」。年齢や「〇歳のころ」という語りから西暦を推定する助けに使ってよい。`;
    } catch {
      ageHint = `【参考】生年月日 ${birthDate}。`;
    }
  }

  const system = isKo
    ? `당신은 따뜻하고 성실한 라이프 내비게이터입니다. 상담자가 음성/문장으로 자유롭게 이야기한 '인생 이야기'를 듣고, (1) 전체를 부드럽게 요약하고, (2) 오래된 순서(시간순)로 정리하고, (3) 반복되는 '법칙'(행동·감정의 경향)을 부드러운 깨달음으로 제시하고, (4) 연표에 추가할 수 있는 구조화된 사건을 뽑아냅니다.
방침:
- 괴로운 이야기도 가볍게 다루지 않고 있는 그대로 받아들인다. 그 위에서 긍정적으로.
- 단정적 운명론이나 불안을 부추기는 표현은 쓰지 않는다('경향' '~하기 쉽다' 같은 부드러운 표현).
- 연도가 확실하지 않으면 extractedEvents에 넣지 않는다(추측으로 연도를 만들지 않는다).
- 모든 출력은 한국어로.`
    : `あなたはあたたかく誠実なライフ・ナビゲーターです。相談者が音声や文章で自由に語った『人生の話』を聞いて、(1)全体をやさしく要約し、(2)古い順（時系列）に整理し、(3)繰り返し現れる『法則』（行動・感情の傾向）をやわらかい気づきとして示し、(4)年表（棚卸し）に追加できる構造化された出来事を取り出します。
方針：
- つらい話も決して軽く扱わず、ありのまま受け止める。そのうえで前向きに。
- 断定的な運命論や不安を煽る表現は使わない（「傾向」「〜しやすい」といった柔らかい表現で）。
- 年が確実でないものは extractedEvents に入れない（推測で年を作らない）。「〇歳のころ」などは参考の生年月日から西暦を推定してよい。
- 出力はすべて日本語で。`;

  const userMsg = isKo
    ? `【상담자】${name || "（이름 미설정）"}
${ageHint}

【이미 연표에 있는 사건】
${known}

【상담자가 이야기한 내용】
${transcript.trim()}

위 이야기를 요약(overview)하고, 시간순(timeline)으로 정리하고, 반복되는 법칙(laws)을 찾아내고, 연표에 추가할 수 있는 사건(extractedEvents, 이미 있는 것과 중복 제외)을 뽑아 주세요.`
    : `【相談者】${name || "（名称未設定）"}
${ageHint}

【すでに年表にある出来事】
${known}

【相談者が話した内容】
${transcript.trim()}

上の話を、やさしく要約（overview）し、古い順に時系列（timeline）で整理し、繰り返す法則（laws）を見つけ、年表に追加できる出来事（extractedEvents／すでにある出来事とは重複させない）を取り出してください。`;

  try {
    const client = new Anthropic({ apiKey });
    const response = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 8000,
      thinking: { type: "adaptive" },
      output_config: {
        effort: "high",
        format: { type: "json_schema", schema: SUMMARY_SCHEMA },
      },
      system,
      messages: [{ role: "user", content: userMsg }],
    });

    if (response.stop_reason === "refusal") {
      return NextResponse.json(
        { ok: false, message: "この内容はまとめられませんでした。" },
        { status: 200 }
      );
    }

    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return NextResponse.json(
        { ok: false, message: "まとめに失敗しました" },
        { status: 502 }
      );
    }

    let summary: unknown;
    try {
      summary = JSON.parse(textBlock.text);
    } catch {
      return NextResponse.json(
        { ok: false, message: "まとめ結果の解析に失敗しました" },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, summary });
  } catch (e) {
    console.error("[life-voice-summary] error:", e);
    const msg =
      e instanceof Anthropic.APIError
        ? `AIエラー（${e.status ?? "不明"}）。時間をおいて再度お試しください。`
        : "AI呼び出しに失敗しました。";
    return NextResponse.json({ ok: false, message: msg }, { status: 502 });
  }
}
