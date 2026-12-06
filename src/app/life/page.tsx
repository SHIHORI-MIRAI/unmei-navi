"use client";

import {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  loadProfile,
  loadLifeEvents,
  saveLifeEvent,
  deleteLifeEvent,
  loadLifeReading,
  saveLifeReading,
  exportLifeEvents,
  importLifeEvents,
  loadLifeDraft,
  saveLifeDraft,
  clearLifeDraft,
  hasLifeDraftContent,
  loadLifeVoiceSummary,
  saveLifeVoiceSummary,
  clearLifeVoiceSummary,
  type LifeEvent,
  type LifeReading,
  type LifeDraft,
  type LifeVoiceSummary,
  type ExtractedLifeEvent,
  type UserProfile,
} from "@/lib/storage";
import {
  getLifePeriod,
  analyzeLifePatterns,
  buildYearCycle,
  buildCycleMatrix,
  buildLifeStory,
  CYCLE_LABELS,
  getPersonalYearMeaning,
  type LifePeriod,
} from "@/lib/divination";
// CYCLE_LABELS_KO は index から再エクスポートされていないため、モジュールから直接読み込む（参照のみ）
import { CYCLE_LABELS_KO } from "@/lib/divination/life-timeline";
import { useI18n } from "@/lib/i18n/provider";
import type { Lang } from "@/lib/i18n/dict";
import UsageHelp from "@/components/UsageHelp";
import VoiceInput from "@/components/VoiceInput";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
  type TooltipItem,
} from "chart.js";
import { Bar, Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend
);

/** カテゴリの値は保存される正の日本語表記。表示のみ翻訳する。 */
const CATEGORIES = [
  "転機", "仕事", "家族", "人間関係", "健康", "学び", "内的気づき", "その他",
];

const CATEGORY_LABELS: Record<Lang, Record<string, string>> = {
  ja: {
    転機: "転機", 仕事: "仕事", 家族: "家族", 人間関係: "人間関係",
    健康: "健康", 学び: "学び", 内的気づき: "内的気づき", その他: "その他",
  },
  ko: {
    転機: "전환점", 仕事: "일", 家族: "가족", 人間関係: "인간관계",
    健康: "건강", 学び: "배움", 内的気づき: "내적 깨달음", その他: "기타",
  },
};

/** value/emoji は言語非依存、ラベルは MAG_LABELS で翻訳 */
const MAGNITUDES: { value: number; emoji: string }[] = [
  { value: 1, emoji: "🔹" },
  { value: 2, emoji: "🔸" },
  { value: 3, emoji: "⭐" },
];

const MAG_LABELS: Record<Lang, Record<number, string>> = {
  ja: { 1: "小さな気づき", 2: "できごと", 3: "人生の節目" },
  ko: { 1: "작은 깨달음", 2: "사건", 3: "인생의 전환점" },
};

const EMOTIONS: { value: number; emoji: string }[] = [
  { value: 1, emoji: "🌧️" },
  { value: 2, emoji: "☁️" },
  { value: 3, emoji: "⛅" },
  { value: 4, emoji: "🌤️" },
  { value: 5, emoji: "☀️" },
];

const EMO_LABELS: Record<Lang, Record<number, string>> = {
  ja: { 1: "つらい", 2: "モヤモヤ", 3: "ふつう", 4: "良い", 5: "最高" },
  ko: { 1: "괴로움", 2: "답답함", 3: "보통", 4: "좋음", 5: "최고" },
};

/** 気持ち5段階の色（人生曲線の点の色分け。天気メタファーに合わせる：雨＝青〜晴れ＝オレンジ） */
const EMOTION_COLORS: Record<number, string> = {
  1: "#60a5fa", // つらい（雨）
  2: "#94a3b8", // モヤモヤ（くもり）
  3: "#a0917b", // ふつう（基準）
  4: "#fbbf24", // 良い
  5: "#f97316", // 最高（晴れ）
};

/** 書き出しを助ける問い（ライフレビューは最初の一件が一番むずかしい） */
const STARTER_PROMPTS: { category: string; labels: Record<Lang, string> }[] = [
  { category: "転機", labels: { ja: "初めての大きな決断", ko: "처음으로 한 큰 결단" } },
  { category: "人間関係", labels: { ja: "転機になった出会い・別れ", ko: "전환점이 된 만남·이별" } },
  { category: "学び", labels: { ja: "夢中になったこと", ko: "푹 빠졌던 일" } },
  { category: "健康", labels: { ja: "乗り越えた困難", ko: "극복한 어려움" } },
  { category: "仕事", labels: { ja: "誇りに思う瞬間", ko: "자랑스러운 순간" } },
  { category: "内的気づき", labels: { ja: "価値観が変わった気づき", ko: "가치관이 바뀐 깨달음" } },
];

/** この画面固有の静的文言（二言語） */
const L: Record<Lang, Record<string, string>> = {
  ja: {
    title: "人生の棚卸し",
    desc: "人生の出来事を時系列に並べ、その時期の運気や星の節目を重ねて、自分の癖・課題・強みを見つめ直すページです。",
    helpTitle: "人生の棚卸しの使い方",
    addEvent: "＋ 出来事・気づきを追加",
    hint: "思い出すヒント：",
    formEdit: "出来事を編集",
    formRecord: "出来事を記録",
    yearField: "年（西暦）",
    monthField: "月（任意）",
    titleField: "出来事・気づき",
    titlePh: "例：転職を決意した / 大切な人と出会った",
    category: "カテゴリ",
    magnitude: "出来事の大きさ",
    emotion: "当時の気持ち（ありのままでOK）",
    learning: "そこで得た気づき・学び（任意・前向きに）",
    learningPh: "この経験から得たもの、今の自分につながっていること...",
    update: "更新する",
    save: "保存する",
    emptyTitle: "まだ出来事がありません",
    footnote:
      "※ 星の節目は年齢による目安です。占いは参考情報として、つらい記憶を無理に振り返る必要はありません。ご自身のペースでどうぞ。",
    pDataN: "数秘の年運",
    pNine: "九星の巡り",
    starOpen: "この時期の星・運気を見る",
    starClose: "星を閉じる",
    backupTitle: "保存とバックアップ",
    backupSave: "⬇ バックアップを保存",
    backupRestore: "⬆ 復元（付け足し）",
    storyTitle: "わたしの人生物語",
    copy: "コピー",
    copied: "コピーしました",
    secPatterns: "繰り返すテーマ",
    secStars: "星との重なり",
    secNow: "今、そしてこれから",
    storyFoot:
      "※ あなたの年表と星の巡りから自動で紡いだ物語です。出来事を追記すると更新されます。",
    cycleTitle: "あなたの9年サイクル",
    upcomingTitle: "これからのリズム",
    matrixTitle: "9年ごとの相似性マップ",
    scrollHint: "← 横にスクロールできます →",
    repeatFound: "位置ごとに見つかった「繰り返し」",
    now: "今",
    matrixFoot:
      "※ 数秘の9年周期に基づく“傾向”です。当てはまらない年を無理に意味づける必要はありません。人生を選び、行動して形にするのは、いつでもあなた自身です。",
    aiTitle: "AIで深く読み解く",
    aiDesc:
      "あなたの年表全体をAIが読み解き、繰り返すパターン・人生の課題・使命・強みを、あなただけの言葉で明確にします。",
    aiGenerating: "読み解いています…（30秒ほどかかります）",
    aiAgain: "もう一度読み解く",
    aiGo: "AIで深く読み解く",
    aiPreparing:
      "AI読み解きはまだ準備中です（現在はルールベースの読み解きをご利用いただけます）。",
    aiFail: "読み解きに失敗しました",
    aiCommError: "通信に失敗しました。時間をおいて試してください。",
    // --- AI処理中の進捗表示 ---
    progressElapsed: "経過 {s} 秒",
    progressNote:
      "このまま少しお待ちください。できあがったら、この下に表示されます。",
    aiReadingTitle: "AIが読み解いています",
    voiceProgTitle: "AIがまとめています",
    voiceEarlyMerged:
      "話した出来事を{n}件、さきに年表へ反映しました（この下に、まとめが順番に出てきます）。",
    insightTitle: "あなたの人生に見える「芽」",
    insightFoot:
      "※ これはルールベースの「芽」です。AIによる深い読み解き（使命・強みの明確化）は近日公開予定です。",
    // --- 下書き ---
    draftSave: "下書き保存",
    draftSaved: "下書きを保存しました",
    draftBannerTitle: "書きかけの下書きがあります",
    draftRestore: "続きを書く",
    draftDiscard: "破棄",
    draftRestored: "下書きから復元しました",
    micHint: "🎤ボタンで音声入力もできます",
    interimLabel: "認識中…",
    // --- 音声でまるごと棚卸し ---
    voiceTitle: "音声でまるごと棚卸し",
    voiceDesc:
      "思い出すまま、声で話してみましょう。大きな出来事（引っ越し・結婚・出産など）に、その時期の星・運気を重ねて、AI が時系列に整理し、あなたの「法則」とこれからのアドバイスを見つけます。",
    voicePh:
      "例：子どものころは…。高校のときに…。20代で転職して…。話すように、思い出すままで大丈夫です。",
    voiceSummarize: "時系列にまとめて法則を見つける",
    voiceSummarizing: "まとめています…（30秒ほどかかります）",
    voiceAgain: "もう一度まとめる",
    voiceClear: "入力をクリア",
    voiceClearConfirm: "入力した内容とまとめを消します。よろしいですか？",
    voiceOverview: "全体のまとめ",
    voiceTimeline: "時系列に整理（星・運気つき）",
    voiceLaws: "見つかった法則（星との重なり）",
    voiceAdvice: "これからのアドバイス",
    voiceExtracted: "話した内容から年表に反映した出来事",
    voiceMerged: "話した出来事を{n}件、年表に追加しました（下のタイムラインとグラフに反映）。",
    voiceMergedNone: "話した出来事は、すでに年表にある内容でした（新しい追加はありません）。",
    voiceNoEvents:
      "話の中から「年（西暦）や年齢」が特定できる出来事が見つからなかったため、年表には取り込めませんでした。「25歳のころ」「2018年に」のように年・年齢を添えて話すと、年表とグラフに反映されます。",
    correctTitle: "気になるところをAIに伝えて直す",
    correctHint:
      "「○○は△年です」のように書いて送ると、まとめと年表を直します。細かい年だけなら、下のタイムラインのカードの年をタップしても直せます。",
    correctPh: "例：2018年の出産は2016年です／引っ越しは転職のあとでした",
    correctBtn: "この内容で直してもらう",
    dateEditSave: "直す",
    dateEditCancel: "やめる",
    voiceAdd: "＋年表に追加",
    voiceAdded: "追加しました",
    voiceEmpty: "まだ何も入力されていません。上の欄に話すか書いてみましょう。",
    voiceFoot:
      "※ AI による整理（参考）です。話した内容はこの端末にのみ保存されます。",
    voiceSaved: "話した内容を保存しました",
    // --- グラフ ---
    chartsTitle: "グラフで実感する",
    chartsDesc: "棚卸しした出来事を、グラフにして振り返ります。",
    chartEmotion: "人生曲線（気持ちの浮き沈み）",
    chartEmotionNote:
      "いま振り返って、その頃どんな気持ちだったかでOK（あとから直せます）。上ほど前向き・下ほどつらい時期。浮き沈みのリズムが見えます。",
    chartEmotionAxisUp: "↑ 前向き・満たされていた",
    chartEmotionAxisDown: "↓ つらい・苦しかった",
    chartEmotionNeutral: "ふつう（基準）",
    chartDecade: "年代別の出来事数",
    chartDecadeNote: "どの年代に動きが多かったかが分かります。",
    chartCategory: "カテゴリ別の件数",
    chartCategoryNote: "人生のどの分野の出来事が多いかが見えます。",
    chartsNeedMore: "出来事が増えるほど、グラフは豊かになります。",
    chartCountUnit: "件",
  },
  ko: {
    title: "인생의 되돌아보기",
    desc: "인생의 사건을 시간순으로 나열하고, 그 시기의 운기나 별의 전환점을 겹쳐, 자신의 버릇·과제·강점을 다시 바라보는 페이지입니다.",
    helpTitle: "인생의 되돌아보기 사용법",
    addEvent: "＋ 사건·깨달음 추가",
    hint: "떠올리는 힌트: ",
    formEdit: "사건을 편집",
    formRecord: "사건을 기록",
    yearField: "연도(서기)",
    monthField: "월(선택)",
    titleField: "사건·깨달음",
    titlePh: "예: 이직을 결심했다 / 소중한 사람을 만났다",
    category: "카테고리",
    magnitude: "사건의 크기",
    emotion: "당시의 기분(있는 그대로 OK)",
    learning: "거기서 얻은 깨달음·배움(선택·긍정적으로)",
    learningPh: "이 경험에서 얻은 것, 지금의 나로 이어지는 것...",
    update: "업데이트",
    save: "저장",
    emptyTitle: "아직 사건이 없습니다",
    footnote:
      "※ 별의 전환점은 나이에 따른 대략적 기준입니다. 점술은 참고 정보로서, 괴로운 기억을 무리하게 되돌아볼 필요는 없습니다. 자신의 페이스로 하세요.",
    pDataN: "수비의 연운",
    pNine: "구성의 순환",
    starOpen: "이 시기의 별·운기 보기",
    starClose: "별 닫기",
    backupTitle: "저장과 백업",
    backupSave: "⬇ 백업 저장",
    backupRestore: "⬆ 복원(추가)",
    storyTitle: "나의 인생 이야기",
    copy: "복사",
    copied: "복사했습니다",
    secPatterns: "반복되는 테마",
    secStars: "별과의 겹침",
    secNow: "지금, 그리고 앞으로",
    storyFoot:
      "※ 당신의 연표와 별의 순환에서 자동으로 엮어낸 이야기입니다. 사건을 추가하면 갱신됩니다.",
    cycleTitle: "당신의 9년 사이클",
    upcomingTitle: "앞으로의 리듬",
    matrixTitle: "9년마다의 유사성 맵",
    scrollHint: "← 옆으로 스크롤할 수 있습니다 →",
    repeatFound: "위치별로 발견된 「반복」",
    now: "지금",
    matrixFoot:
      "※ 수비의 9년 주기에 근거한 “경향”입니다. 들어맞지 않는 해를 무리하게 의미 부여할 필요는 없습니다. 인생을 선택하고, 행동하여 형태로 만드는 것은, 언제나 당신 자신입니다.",
    aiTitle: "AI로 깊이 읽어내기",
    aiDesc:
      "당신의 연표 전체를 AI가 읽어내어, 반복되는 패턴·인생의 과제·사명·강점을, 당신만의 언어로 명확하게 합니다.",
    aiGenerating: "읽어내고 있습니다…(30초 정도 걸립니다)",
    aiAgain: "다시 읽어내기",
    aiGo: "AI로 깊이 읽어내기",
    aiPreparing:
      "AI 읽어내기는 아직 준비 중입니다(현재는 규칙 기반 읽어내기를 이용하실 수 있습니다).",
    aiFail: "읽어내기에 실패했습니다",
    aiCommError: "통신에 실패했습니다. 시간을 두고 다시 시도해 주세요.",
    // --- AI 처리 중 진행 표시 ---
    progressElapsed: "경과 {s}초",
    progressNote: "잠시만 기다려 주세요. 완성되면 아래에 표시됩니다.",
    aiReadingTitle: "AI가 읽어내고 있습니다",
    voiceProgTitle: "AI가 정리하고 있습니다",
    voiceEarlyMerged:
      "이야기한 사건 {n}건을 먼저 연표에 반영했습니다(아래에 정리가 차례로 나타납니다).",
    insightTitle: "당신의 인생에 보이는 「싹」",
    insightFoot:
      "※ 이것은 규칙 기반의 「싹」입니다. AI에 의한 깊은 읽어내기(사명·강점의 명확화)는 곧 공개 예정입니다.",
    // --- 임시저장 ---
    draftSave: "임시저장",
    draftSaved: "임시저장했습니다",
    draftBannerTitle: "작성 중인 임시저장이 있습니다",
    draftRestore: "이어서 쓰기",
    draftDiscard: "삭제",
    draftRestored: "임시저장에서 복원했습니다",
    micHint: "🎤 버튼으로 음성 입력도 가능합니다",
    interimLabel: "인식 중…",
    // --- 음성으로 통째로 되돌아보기 ---
    voiceTitle: "음성으로 통째로 되돌아보기",
    voiceDesc:
      "떠오르는 대로 소리 내어 말해 보세요. 큰 사건(이사·결혼·출산 등)에 그 시기의 별·운기를 겹쳐, AI가 시간순으로 정리하고 당신의 「법칙」과 앞으로의 조언을 찾아냅니다.",
    voicePh:
      "예: 어릴 때는…. 고등학교 때…. 20대에 이직해서…. 말하듯이, 떠오르는 대로 괜찮습니다.",
    voiceSummarize: "시간순으로 정리하고 법칙 찾기",
    voiceSummarizing: "정리하고 있습니다…(30초 정도 걸립니다)",
    voiceAgain: "다시 정리하기",
    voiceClear: "입력 지우기",
    voiceClearConfirm: "입력한 내용과 정리 결과를 지웁니다. 괜찮으신가요?",
    voiceOverview: "전체 요약",
    voiceTimeline: "시간순 정리(별·운기 포함)",
    voiceLaws: "발견된 법칙(별과의 겹침)",
    voiceAdvice: "앞으로의 조언",
    voiceExtracted: "이야기에서 연표에 반영한 사건",
    voiceMerged: "이야기한 사건을 {n}건 연표에 추가했습니다(아래 타임라인과 그래프에 반영).",
    voiceMergedNone: "이야기한 사건은 이미 연표에 있는 내용이었습니다(새로 추가된 것은 없습니다).",
    voiceNoEvents:
      "이야기에서 「연도(서기)나 나이」를 특정할 수 있는 사건을 찾지 못해 연표에 반영하지 못했습니다. 「25살 무렵」「2018년에」처럼 연도·나이를 덧붙여 말하면 연표와 그래프에 반영됩니다.",
    correctTitle: "마음에 걸리는 부분을 AI에게 전해 고치기",
    correctHint:
      "「○○는 △년입니다」처럼 적어 보내면 요약과 연표를 고칩니다. 연도만 간단히라면 아래 타임라인 카드의 연도를 탭해서도 고칠 수 있습니다.",
    correctPh: "예: 2018년의 출산은 2016년입니다 / 이사는 이직 후였습니다",
    correctBtn: "이 내용으로 고치기",
    dateEditSave: "고치기",
    dateEditCancel: "취소",
    voiceAdd: "＋연표에 추가",
    voiceAdded: "추가했습니다",
    voiceEmpty: "아직 아무것도 입력되지 않았습니다. 위 칸에 말하거나 써 보세요.",
    voiceFoot:
      "※ AI에 의한 정리(참고)입니다. 말한 내용은 이 기기에만 저장됩니다.",
    voiceSaved: "말한 내용을 저장했습니다",
    // --- 그래프 ---
    chartsTitle: "그래프로 실감하기",
    chartsDesc: "되돌아본 사건을 그래프로 돌아봅니다.",
    chartEmotion: "인생 곡선(기분의 오르내림)",
    chartEmotionNote:
      "지금 돌아보며 그 무렵 어떤 기분이었는지로 OK(나중에 고칠 수 있습니다). 위일수록 긍정적·아래일수록 힘들었던 시기. 오르내림의 리듬이 보입니다.",
    chartEmotionAxisUp: "↑ 긍정적·충만했던",
    chartEmotionAxisDown: "↓ 괴롭고·힘들었던",
    chartEmotionNeutral: "보통(기준)",
    chartDecade: "연대별 사건 수",
    chartDecadeNote: "어느 연대에 움직임이 많았는지 알 수 있습니다.",
    chartCategory: "카테고리별 건수",
    chartCategoryNote: "인생의 어느 분야의 사건이 많은지 보입니다.",
    chartsNeedMore: "사건이 늘수록 그래프가 풍부해집니다.",
    chartCountUnit: "건",
  },
};

/** 使い方ステップ（JSX・二言語） */
const HELP_STEPS: Record<Lang, ReactNode[]> = {
  ja: [
    <>大きな出来事（転職・出会い・別れ・決断など）から、<strong>小さな気づき</strong>まで、思い出した順でOK。年（できれば月）と一言を記録します。</>,
    <>つらかった出来事も<strong>ありのまま</strong>で大丈夫。感情はそのまま、意味づけ（学び）は前向きに残せます。</>,
    <>保存すると、その時期の<strong>運気（数秘・九星）や星の節目（土星回帰など）</strong>が自動で重なります。</>,
    <>3件以上たまると、<strong>繰り返すテーマ＝人生の癖・課題の「芽」</strong>が見えてきます。</>,
  ],
  ko: [
    <>큰 사건(이직·만남·이별·결단 등)부터 <strong>작은 깨달음</strong>까지, 떠오른 순서대로 OK. 연도(가능하면 월)와 한마디를 기록합니다.</>,
    <>괴로웠던 사건도 <strong>있는 그대로</strong> 괜찮습니다. 감정은 그대로, 의미 부여(배움)는 긍정적으로 남길 수 있습니다.</>,
    <>저장하면 그 시기의 <strong>운기(수비·구성기학)나 별의 전환점(토성 회귀 등)</strong>이 자동으로 겹쳐집니다.</>,
    <>3건 이상 모이면 <strong>반복되는 테마＝인생의 버릇·과제의 「싹」</strong>이 보이기 시작합니다.</>,
  ],
};

/** バックアップ説明（JSX・二言語） */
const BACKUP_DESC: Record<Lang, ReactNode> = {
  ja: (
    <>
      入力した内容は<strong className="text-foreground/80">自動で保存</strong>され、
      いつでも追記できます（次に開いたときも残っています）。
      機種変更やブラウザの変更に備えて、ときどきバックアップを保存しておくと安心です。
    </>
  ),
  ko: (
    <>
      입력한 내용은<strong className="text-foreground/80">자동으로 저장</strong>되며,
      언제든 추가할 수 있습니다(다음에 열었을 때도 남아 있습니다).
      기기 변경이나 브라우저 변경에 대비해, 가끔 백업을 저장해 두면 안심입니다.
    </>
  ),
};

/** 相似性マップ説明（JSX・二言語） */
const MATRIX_DESC: Record<Lang, ReactNode> = {
  ja: (
    <>
      人生を9年周期で“積み重ねて”並べました。
      <strong className="text-foreground/80">縦（上から下）</strong>
      に見ると、同じ数の年に似たことが起きていないか——あなただけのリズムが見えてきます。
      記録の少ない年は、無理に意味づけしません。
    </>
  ),
  ko: (
    <>
      인생을 9년 주기로 “쌓아서” 나열했습니다.
      <strong className="text-foreground/80">세로(위에서 아래로)</strong>
      로 보면, 같은 수의 해에 비슷한 일이 일어나지 않았는지——당신만의 리듬이 보이기 시작합니다.
      기록이 적은 해는 무리하게 의미를 부여하지 않습니다.
    </>
  ),
};

/** AI読み解きの各セクション見出し（二言語） */
const AI_SECTIONS: {
  key: keyof LifeReading;
  labels: Record<Lang, string>;
  emoji: string;
}[] = [
  { key: "themes", labels: { ja: "繰り返すテーマ（人生の癖・課題）", ko: "반복되는 테마(인생의 버릇·과제)" }, emoji: "🔁" },
  { key: "timing", labels: { ja: "出来事と星の重なり", ko: "사건과 별의 겹침" }, emoji: "🪐" },
  { key: "strengths", labels: { ja: "あなたの強み", ko: "당신의 강점" }, emoji: "💪" },
  { key: "mission", labels: { ja: "今世の使命", ko: "이번 생의 사명" }, emoji: "🌟" },
  { key: "message", labels: { ja: "これからへのメッセージ", ko: "앞으로를 향한 메시지" }, emoji: "💌" },
];

/** 相似性マップの確信度ラベル（二言語） */
const CONF_LABELS: Record<Lang, Record<string, string>> = {
  ja: { clear: "くっきり", soft: "ゆるやか", thin: "手がかり少" },
  ko: { clear: "뚜렷함", soft: "완만함", thin: "단서 적음" },
};

/** 年代グループの見出しラベル */
function decadeLabel(decade: number, lang: Lang): string {
  if (decade === 0) return lang === "ko" ? "유년기(0~9세)" : "幼少期（0〜9歳）";
  return lang === "ko" ? `${decade}대` : `${decade}代`;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export default function LifePage() {
  const router = useRouter();
  const { t, lang } = useI18n();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [events, setEvents] = useState<LifeEvent[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  // 下書き（保存前の書きかけ）とミニ通知・音声の認識途中テキスト（欄ごと）
  const [draft, setDraft] = useState<LifeDraft | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [interimTitle, setInterimTitle] = useState("");
  const [interimLearning, setInterimLearning] = useState("");

  const nowYear = new Date().getFullYear();

  // フォーム状態
  const [year, setYear] = useState(nowYear);
  const [month, setMonth] = useState<number | "">("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("転機");
  const [magnitude, setMagnitude] = useState(2);
  const [emotion, setEmotion] = useState(3);
  const [learning, setLearning] = useState("");

  useEffect(() => {
    const p = loadProfile();
    if (!p) {
      router.push("/profile");
      return;
    }
    setProfile(p);
    setEvents(loadLifeEvents());
    setDraft(loadLifeDraft());
  }, [router]);

  const refreshEvents = useCallback(() => setEvents(loadLifeEvents()), []);

  // ミニ通知（数秒で自動的に消える）
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashToast = useCallback((m: string) => {
    setToast(m);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2500);
  }, []);
  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  // 新規フォームの入力を自動で下書き保存（保存前に閉じても失わない）。
  // 編集中（editingId あり）は既存データなので下書きにしない。
  useEffect(() => {
    if (!showForm || editingId) return;
    const d: LifeDraft = {
      year,
      month,
      title,
      category,
      magnitude,
      emotion,
      learning,
      savedAt: new Date().toISOString(),
    };
    if (hasLifeDraftContent(d)) {
      saveLifeDraft(d);
      setDraft(d);
    }
  }, [showForm, editingId, year, month, title, category, magnitude, emotion, learning]);

  const resetForm = useCallback(() => {
    setYear(nowYear);
    setMonth("");
    setTitle("");
    setCategory("転機");
    setMagnitude(2);
    setEmotion(3);
    setLearning("");
    setEditingId(null);
    setShowForm(false);
    setInterimTitle("");
    setInterimLearning("");
  }, [nowYear]);

  const handleSave = useCallback(() => {
    if (!title.trim() || !year) return;
    const event: LifeEvent = {
      id: editingId || generateId(),
      year,
      month: month === "" ? undefined : Number(month),
      title: title.trim(),
      category,
      magnitude,
      emotion,
      learning: learning.trim(),
      createdAt: editingId
        ? events.find((e) => e.id === editingId)?.createdAt || new Date().toISOString()
        : new Date().toISOString(),
      updatedAt: editingId ? new Date().toISOString() : undefined,
      // 手入力・手編集した出来事は "manual"＝音声まとめの作り直しで消えないよう保護
      source: "manual",
    };
    saveLifeEvent(event);
    setEvents(loadLifeEvents());
    // 正式に保存できたので、書きかけの下書きは役目を終える（新規登録時のみ）
    if (!editingId) {
      clearLifeDraft();
      setDraft(null);
    }
    resetForm();
  }, [year, month, title, category, magnitude, emotion, learning, editingId, events, resetForm]);

  // 「下書き保存」：今の入力を下書きとして残してフォームを閉じる
  const handleDraftSave = useCallback(() => {
    const d: LifeDraft = {
      year,
      month,
      title,
      category,
      magnitude,
      emotion,
      learning,
      savedAt: new Date().toISOString(),
    };
    saveLifeDraft(d);
    setDraft(d);
    setInterimTitle("");
    setInterimLearning("");
    setShowForm(false);
    setEditingId(null);
    flashToast(L[lang].draftSaved);
  }, [year, month, title, category, magnitude, emotion, learning, lang, flashToast]);

  // 「続きを書く」：下書きをフォームに復元して開く
  const handleRestoreDraft = useCallback(() => {
    const d = loadLifeDraft();
    if (!d) return;
    setYear(d.year ?? nowYear);
    setMonth(d.month ?? "");
    setTitle(d.title ?? "");
    setCategory(d.category ?? "転機");
    setMagnitude(d.magnitude ?? 2);
    setEmotion(d.emotion ?? 3);
    setLearning(d.learning ?? "");
    setEditingId(null);
    setShowForm(true);
    flashToast(L[lang].draftRestored);
  }, [nowYear, lang, flashToast]);

  // 「破棄」：下書きを消す
  const handleDiscardDraft = useCallback(() => {
    clearLifeDraft();
    setDraft(null);
  }, []);

  const formRef = useRef<HTMLDivElement>(null);

  const handleEdit = useCallback((e: LifeEvent) => {
    setYear(e.year);
    setMonth(e.month ?? "");
    setTitle(e.title);
    setCategory(e.category);
    setMagnitude(e.magnitude);
    setEmotion(e.emotion);
    setLearning(e.learning);
    setEditingId(e.id);
    setShowForm(true);
  }, []);

  // フォームを開いたら、その位置まで自動スクロール（下のカードで編集を押しても
  // フォームが画面外で開いて「編集できない」ように見える問題を防ぐ）
  useEffect(() => {
    if (showForm && formRef.current) {
      formRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [showForm, editingId]);

  const handleDelete = useCallback((id: string) => {
    deleteLifeEvent(id);
    setEvents(loadLifeEvents());
  }, []);

  // カードで年・月をその場修正したとき（手修正＝"manual"として保存）
  const handleDateSave = useCallback((e: LifeEvent) => {
    saveLifeEvent(e);
    setEvents(loadLifeEvents());
  }, []);

  const startWithPrompt = useCallback(
    (p: { category: string; labels: Record<Lang, string> }) => {
      setTitle(p.labels[lang]);
      setCategory(p.category);
      setShowForm(true);
    },
    [lang]
  );

  // 年→月の昇順（人生の物語＝時系列）
  const sorted = useMemo(
    () =>
      [...events].sort(
        (a, b) => a.year - b.year || (a.month ?? 0) - (b.month ?? 0)
      ),
    [events]
  );

  const insight = useMemo(
    () => (profile ? analyzeLifePatterns(events, profile.birthDate, lang) : null),
    [events, profile, lang]
  );

  const birthYear = profile ? Number(profile.birthDate.split("-")[0]) : nowYear;

  // 年代（0代/10代/20代…）でグルーピング
  const groups = useMemo(() => {
    const by = new Map<number, LifeEvent[]>();
    for (const e of sorted) {
      const age = e.year - birthYear;
      const decade = Math.floor(Math.max(0, age) / 10) * 10;
      const arr = by.get(decade) ?? [];
      arr.push(e);
      by.set(decade, arr);
    }
    return [...by.entries()].sort((a, b) => a[0] - b[0]);
  }, [sorted, birthYear]);

  if (!profile) {
    return <p className="text-muted text-center py-10">{t("astro.loading")}</p>;
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-accent-orange flex items-center gap-2">
        <span className="text-accent-gold">📜</span>
        {L[lang].title}
      </h2>
      <p className="text-xs text-muted leading-relaxed -mt-1">{L[lang].desc}</p>

      <UsageHelp
        storageKey="usage-help-life"
        title={L[lang].helpTitle}
        steps={HELP_STEPS[lang]}
      />

      {/* ミニ通知（下書き保存・復元など） */}
      {toast && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-20 z-50 bg-foreground/90 text-white text-xs rounded-full px-4 py-2 shadow-lg animate-fade-up">
          {toast}
        </div>
      )}

      {/* 書きかけの下書きがあれば、追加ボタンの代わりに復元バナーを出す */}
      {!showForm &&
        (hasLifeDraftContent(draft) ? (
          <div className="bg-accent-gold/5 border border-accent-gold/40 rounded-2xl p-4 shadow-sm space-y-2.5">
            <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
              <span className="text-accent-gold">✍️</span> {L[lang].draftBannerTitle}
            </p>
            {draft?.title?.trim() && (
              <p className="text-xs text-muted truncate">
                「{draft.title.trim()}」
                {draft.savedAt && (
                  <span className="ml-1 text-muted/60">
                    （{new Date(draft.savedAt).toLocaleString(lang === "ko" ? "ko-KR" : "ja-JP")}）
                  </span>
                )}
              </p>
            )}
            <div className="flex gap-2">
              <button
                onClick={handleRestoreDraft}
                className="flex-1 bg-accent-orange text-white rounded-xl py-2.5 text-sm font-medium hover:bg-accent-orange/90 transition-colors"
              >
                {L[lang].draftRestore}
              </button>
              <button
                onClick={handleDiscardDraft}
                className="px-4 bg-white border border-card-border rounded-xl py-2.5 text-sm font-medium text-muted hover:border-danger hover:text-danger transition-colors"
              >
                {L[lang].draftDiscard}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <button
              onClick={() => setShowForm(true)}
              className="w-full bg-accent-orange text-white rounded-xl py-3 text-sm font-medium hover:bg-accent-orange/90 transition-colors"
            >
              {L[lang].addEvent}
            </button>
            <div className="flex flex-wrap gap-1.5 items-center">
              <span className="text-[11px] text-muted">{L[lang].hint}</span>
              {STARTER_PROMPTS.map((p) => (
                <button
                  key={p.category + p.labels.ja}
                  onClick={() => startWithPrompt(p)}
                  className="text-[11px] px-2.5 py-1 rounded-full border border-accent-gold/30 bg-accent-gold/5 text-foreground/70 hover:border-accent-gold hover:text-accent-orange transition-colors"
                >
                  {p.labels[lang]}
                </button>
              ))}
            </div>
          </div>
        ))}

      {/* 入力フォーム */}
      {showForm && (
        <div
          ref={formRef}
          className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-foreground">
              {editingId ? L[lang].formEdit : L[lang].formRecord}
            </h3>
            <button onClick={resetForm} className="text-xs text-muted hover:text-foreground">
              {t("common.cancel")}
            </button>
          </div>

          {/* 年・月 */}
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="text-xs text-muted block mb-1.5">{L[lang].yearField}</label>
              <input
                type="number"
                value={year}
                min={birthYear}
                max={nowYear}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-full bg-background border border-card-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-accent-orange"
              />
              <p className="text-[10px] text-muted mt-1">
                {year
                  ? lang === "ko"
                    ? `${year - birthYear}세 무렵`
                    : `${year - birthYear}歳ごろ`
                  : ""}
              </p>
            </div>
            <div className="w-28">
              <label className="text-xs text-muted block mb-1.5">{L[lang].monthField}</label>
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value === "" ? "" : Number(e.target.value))}
                className="w-full bg-background border border-card-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-accent-orange"
              >
                <option value="">—</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {lang === "ko" ? `${m}월` : `${m}月`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* タイトル */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs text-muted">{L[lang].titleField}</label>
              <VoiceInput
                lang={lang}
                onAppend={(text) => setTitle((prev) => prev + text)}
                onInterim={setInterimTitle}
              />
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={L[lang].titlePh}
              className="w-full bg-background border border-card-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted/50 focus:outline-none focus:border-accent-orange"
            />
            {interimTitle && (
              <p className="text-[11px] text-accent-orange/70 mt-1">
                {L[lang].interimLabel} {interimTitle}
              </p>
            )}
          </div>

          {/* カテゴリ */}
          <div>
            <label className="text-xs text-muted block mb-1.5">{L[lang].category}</label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                    category === c
                      ? "border-accent-orange bg-accent-orange/10 text-accent-orange"
                      : "border-card-border text-muted hover:border-accent-orange/50"
                  }`}
                >
                  {CATEGORY_LABELS[lang][c]}
                </button>
              ))}
            </div>
          </div>

          {/* 大きさ */}
          <div>
            <label className="text-xs text-muted block mb-1.5">{L[lang].magnitude}</label>
            <div className="flex gap-2">
              {MAGNITUDES.map((mg) => (
                <button
                  key={mg.value}
                  onClick={() => setMagnitude(mg.value)}
                  className={`flex-1 flex flex-col items-center gap-0.5 py-2 rounded-lg border transition-colors ${
                    magnitude === mg.value
                      ? "border-accent-orange bg-accent-orange/10"
                      : "border-card-border hover:border-accent-orange/50"
                  }`}
                >
                  <span className="text-base">{mg.emoji}</span>
                  <span className="text-[10px] text-muted">{MAG_LABELS[lang][mg.value]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 当時の感情（ありのまま） */}
          <div>
            <label className="text-xs text-muted block mb-1.5">{L[lang].emotion}</label>
            <div className="flex gap-2">
              {EMOTIONS.map((em) => (
                <button
                  key={em.value}
                  onClick={() => setEmotion(em.value)}
                  className={`flex-1 flex flex-col items-center gap-0.5 py-2 rounded-lg border transition-colors ${
                    emotion === em.value
                      ? "border-accent-orange bg-accent-orange/10"
                      : "border-card-border hover:border-accent-orange/50"
                  }`}
                >
                  <span className="text-lg">{em.emoji}</span>
                  <span className="text-[10px] text-muted">{EMO_LABELS[lang][em.value]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 学び・気づき */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs text-muted">{L[lang].learning}</label>
              <VoiceInput
                lang={lang}
                continuous
                onAppend={(text) =>
                  setLearning((prev) => (prev ? prev + text : text))
                }
                onInterim={setInterimLearning}
              />
            </div>
            <textarea
              value={learning}
              onChange={(e) => setLearning(e.target.value)}
              placeholder={L[lang].learningPh}
              rows={3}
              className="w-full bg-background border border-card-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted/50 focus:outline-none focus:border-accent-orange resize-none"
            />
            {interimLearning && (
              <p className="text-[11px] text-accent-orange/70 mt-1">
                {L[lang].interimLabel} {interimLearning}
              </p>
            )}
          </div>

          {/* その時期の星プレビュー */}
          {year >= birthYear && (
            <PeriodPanel period={getLifePeriod(profile.birthDate, year, lang)} compact />
          )}

          <div className="space-y-2">
            <button
              onClick={handleSave}
              disabled={!title.trim()}
              className="w-full bg-accent-orange text-white rounded-xl py-2.5 text-sm font-medium hover:bg-accent-orange/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {editingId ? L[lang].update : L[lang].save}
            </button>
            {/* 新規入力のときだけ「下書き保存」を出す（編集は常に本保存） */}
            {!editingId && (
              <button
                onClick={handleDraftSave}
                className="w-full bg-white border border-accent-gold/40 text-accent-orange rounded-xl py-2 text-xs font-medium hover:border-accent-gold transition-colors"
              >
                {L[lang].draftSave}
              </button>
            )}
            <p className="text-[10px] text-muted/70 text-center">{L[lang].micHint}</p>
          </div>
        </div>
      )}

      {/* 音声でまるごと棚卸し（時系列まとめ＋法則） */}
      <VoiceStocktakeSection profile={profile} events={events} onAdded={refreshEvents} />

      {/* 保存とバックアップ */}
      <BackupCard onImported={() => setEvents(loadLifeEvents())} />

      {/* グラフで実感する（棚卸しの可視化） */}
      <ChartsSection events={events} birthYear={birthYear} />

      {/* 気づきの芽（3件以上でパターン抽出） */}
      {insight && insight.eventCount > 0 && <InsightCard insight={insight} />}

      {/* あなたの9年サイクル（数秘×出来事） */}
      <YearCycleSection profile={profile} events={events} />

      {/* 9年ごとの相似性マップ（積み重ねマトリクス・縦読み） */}
      <CycleMatrixSection profile={profile} events={events} />

      {/* わたしの人生物語（出来事×星の巡り） */}
      <LifeStorySection profile={profile} events={events} />

      {/* タイムライン（年代グループ） */}
      {sorted.length > 0 ? (
        <div className="space-y-5">
          {groups.map(([decade, evs]) => (
            <div key={decade} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-accent-gold whitespace-nowrap">
                  {decadeLabel(decade, lang)}
                </span>
                <span className="flex-1 h-px bg-accent-gold/20" />
                <span className="text-[10px] text-muted">
                  {lang === "ko" ? `${evs.length}건` : `${evs.length}件`}
                </span>
              </div>
              {evs.map((e) => (
                <LifeEventCard
                  key={e.id}
                  event={e}
                  birthDate={profile.birthDate}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  onDateSave={handleDateSave}
                />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-card-bg border border-card-border rounded-2xl p-6 shadow-sm text-center">
          <p className="text-sm text-muted mb-2">{L[lang].emptyTitle}</p>
          <p className="text-xs text-muted/70">
            {lang === "ko" ? (
              <>
                기억나는 큰 사건부터,<br />
                하나씩 적어 봅시다
              </>
            ) : (
              <>
                覚えている大きな出来事から、<br />
                ひとつずつ書き出してみましょう
              </>
            )}
          </p>
        </div>
      )}

      {/* AIで深く読み解く（Phase 2） */}
      <AiReadingSection profile={profile} events={events} />

      <p className="text-center text-xs text-muted/60 px-4 leading-relaxed">
        {L[lang].footnote}
      </p>
    </div>
  );
}

// --- サブコンポーネント ---

/** その時期の運気・星の節目パネル */
function PeriodPanel({ period, compact = false }: { period: LifePeriod; compact?: boolean }) {
  const { lang } = useI18n();
  return (
    <div className="bg-accent-orange/5 border border-accent-orange/20 rounded-xl p-3 space-y-2">
      <p className="text-xs font-medium text-accent-gold flex items-center gap-1">
        <span>✦</span>{" "}
        {lang === "ko"
          ? `${period.age}세 무렵(${period.year}년)의 별과 운기`
          : `${period.age}歳ごろ（${period.year}年）の星と運気`}
      </p>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <span className="text-muted">{L[lang].pDataN}</span>
          <p className="text-foreground/90 font-medium">
            {period.personalYear}：{period.personalYearTheme}
          </p>
        </div>
        <div>
          <span className="text-muted">{L[lang].pNine}</span>
          <p className="text-foreground/90 font-medium">
            {period.nineStarDirection || "—"}
          </p>
        </div>
      </div>
      {!compact && (
        <p className="text-[11px] text-muted leading-relaxed">
          {period.personalYearAdvice}
        </p>
      )}
      {period.milestones.length > 0 && (
        <div className="space-y-1 pt-1">
          {period.milestones.map((m) => (
            <div
              key={m.key}
              className="flex items-start gap-1.5 text-[11px] bg-white/60 rounded-lg px-2.5 py-1.5"
            >
              <span className="text-sm leading-none mt-0.5">{m.emoji}</span>
              <p className="text-foreground/85 leading-relaxed">
                <span className="font-bold">{m.label}</span>：{m.theme}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LifeEventCard({
  event,
  birthDate,
  onEdit,
  onDelete,
  onDateSave,
}: {
  event: LifeEvent;
  birthDate: string;
  onEdit: (e: LifeEvent) => void;
  onDelete: (id: string) => void;
  /** 年・月をその場で直したときの保存（手修正として保護される） */
  onDateSave: (e: LifeEvent) => void;
}) {
  const { t, lang } = useI18n();
  const [showPeriod, setShowPeriod] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [editingDate, setEditingDate] = useState(false);
  const [yr, setYr] = useState(String(event.year));
  const [mo, setMo] = useState(event.month ? String(event.month) : "");
  const birthYear = Number(birthDate.split("-")[0]);
  const age = event.year - birthYear;

  function saveDate() {
    const y = parseInt(yr, 10);
    if (!Number.isFinite(y) || y < 1900 || y > 2100) {
      setEditingDate(false);
      return;
    }
    const mi = parseInt(mo, 10);
    const m =
      mo.trim() === "" || !Number.isFinite(mi) || mi < 1
        ? undefined
        : Math.min(12, mi);
    onDateSave({
      ...event,
      year: y,
      month: m,
      source: "manual",
      updatedAt: new Date().toISOString(),
    });
    setEditingDate(false);
  }
  const mag = MAGNITUDES.find((m) => m.value === event.magnitude);
  const em = EMOTIONS.find((e) => e.value === event.emotion);

  return (
    <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          {/* 年齢バッジ */}
          <div className="flex-shrink-0 text-center">
            <div className="w-11 h-11 rounded-full bg-accent-gold/10 border border-accent-gold/30 flex flex-col items-center justify-center">
              <span className="text-sm font-bold text-accent-orange leading-none">{age}</span>
              <span className="text-[8px] text-muted">{lang === "ko" ? "세" : "歳"}</span>
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm">{mag?.emoji}</span>
              <p className="text-sm font-bold text-foreground leading-tight">{event.title}</p>
            </div>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              {editingDate ? (
                <span className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    inputMode="numeric"
                    value={yr}
                    onChange={(e) => setYr(e.target.value)}
                    className="w-14 bg-background border border-accent-orange/40 rounded px-1 py-0.5 text-[11px] text-foreground focus:outline-none focus:border-accent-orange"
                  />
                  <span className="text-[10px] text-muted">{lang === "ko" ? "년" : "年"}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={mo}
                    onChange={(e) => setMo(e.target.value)}
                    placeholder="--"
                    className="w-10 bg-background border border-accent-orange/40 rounded px-1 py-0.5 text-[11px] text-foreground focus:outline-none focus:border-accent-orange"
                  />
                  <span className="text-[10px] text-muted">{lang === "ko" ? "월" : "月"}</span>
                  <button
                    onClick={saveDate}
                    className="text-[10px] text-accent-orange font-bold px-1.5 py-0.5 rounded bg-accent-orange/10"
                  >
                    {L[lang].dateEditSave}
                  </button>
                  <button
                    onClick={() => setEditingDate(false)}
                    className="text-[10px] text-muted px-1"
                  >
                    {L[lang].dateEditCancel}
                  </button>
                </span>
              ) : (
                <button
                  onClick={() => {
                    setYr(String(event.year));
                    setMo(event.month ? String(event.month) : "");
                    setEditingDate(true);
                  }}
                  title={lang === "ko" ? "연도 고치기" : "年を直す"}
                  className="text-[10px] text-muted hover:text-accent-orange inline-flex items-center gap-0.5 rounded px-1 -mx-1 hover:bg-accent-orange/5 transition-colors"
                >
                  {lang === "ko"
                    ? `${event.year}년${event.month ? `${event.month}월` : ""}`
                    : `${event.year}年${event.month ? `${event.month}月` : ""}`}
                  <span className="text-[9px] opacity-60">✏️</span>
                </button>
              )}
              <span className="text-[10px] bg-accent-orange/10 text-accent-orange px-1.5 py-0.5 rounded-full">
                {CATEGORY_LABELS[lang][event.category] ?? event.category}
              </span>
              <span className="text-[11px]" title={em ? EMO_LABELS[lang][em.value] : ""}>
                {em?.emoji}
              </span>
            </div>
          </div>
        </div>

        {/* メニュー */}
        <div className="relative flex-shrink-0">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="text-muted hover:text-foreground text-sm px-1"
          >
            ···
          </button>
          {showMenu && (
            <div className="absolute right-0 top-6 bg-card-bg border border-card-border rounded-lg shadow-lg z-10 min-w-[100px]">
              <button
                onClick={() => { onEdit(event); setShowMenu(false); }}
                className="block w-full text-left text-xs px-3 py-2 hover:bg-accent-orange/5 text-foreground/80"
              >
                {t("common.edit")}
              </button>
              <button
                onClick={() => { onDelete(event.id); setShowMenu(false); }}
                className="block w-full text-left text-xs px-3 py-2 hover:bg-danger/5 text-danger"
              >
                {t("common.delete")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 学び */}
      {event.learning && (
        <p className="text-sm text-foreground/80 leading-relaxed whitespace-pre-wrap pl-[54px]">
          {event.learning}
        </p>
      )}

      {/* その時期の星トグル */}
      <div className="pl-[54px]">
        <button
          onClick={() => setShowPeriod(!showPeriod)}
          className="text-[11px] text-muted hover:text-accent-gold flex items-center gap-1"
        >
          <span>{showPeriod ? "▾" : "▸"}</span>
          {showPeriod ? L[lang].starClose : L[lang].starOpen}
        </button>
        {showPeriod && (
          <div className="mt-2">
            <PeriodPanel period={getLifePeriod(birthDate, event.year, lang)} />
          </div>
        )}
      </div>
    </div>
  );
}

/** 保存とバックアップ（自動保存の安心表示＋書き出し/復元） */
function BackupCard({ onImported }: { onImported: () => void }) {
  const { lang } = useI18n();
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function download() {
    try {
      const blob = new Blob([exportLifeEvents()], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const today = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `jinsei-tanaoroshi-${today}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMsg(
        lang === "ko"
          ? "백업을 저장했습니다. 소중히 보관해 주세요."
          : "バックアップを保存しました。大切に保管してください。"
      );
    } catch {
      setMsg(lang === "ko" ? "저장에 실패했습니다." : "保存に失敗しました。");
    }
  }

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importLifeEvents(String(reader.result));
      if (res.ok) {
        setMsg(
          lang === "ko"
            ? `백업에서 ${res.added}건을 복원했습니다.`
            : `バックアップから ${res.added}件 を復元しました。`
        );
        onImported();
      } else {
        setMsg(
          lang === "ko"
            ? "복원할 수 없었습니다. 파일을 확인해 주세요."
            : "復元できませんでした。ファイルをご確認ください。"
        );
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2.5">
      <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
        <span className="text-accent-gold">💾</span> {L[lang].backupTitle}
      </p>
      <p className="text-[11px] text-muted leading-relaxed">{BACKUP_DESC[lang]}</p>
      <div className="flex gap-2">
        <button
          onClick={download}
          className="flex-1 bg-accent-orange/10 text-accent-orange border border-accent-orange/30 rounded-xl py-2 text-xs font-medium hover:bg-accent-orange/15 transition-colors"
        >
          {L[lang].backupSave}
        </button>
        <button
          onClick={() => fileRef.current?.click()}
          className="flex-1 bg-white border border-card-border rounded-xl py-2 text-xs font-medium text-muted hover:border-accent-gold transition-colors"
        >
          {L[lang].backupRestore}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          onChange={onFile}
          className="hidden"
        />
      </div>
      {msg && (
        <p className="text-[11px] text-accent-gold bg-accent-gold/5 rounded-lg px-3 py-2 leading-relaxed">
          {msg}
        </p>
      )}
    </div>
  );
}

/** わたしの人生物語（出来事×星の巡りを流れる文章に紡ぐ）— ルールベース・API不要 */
function LifeStorySection({
  profile,
  events,
}: {
  profile: UserProfile;
  events: LifeEvent[];
}) {
  const { lang } = useI18n();
  const nowYear = new Date().getFullYear();
  const [copied, setCopied] = useState(false);

  const story = useMemo(
    () => buildLifeStory(profile.birthDate, events, nowYear, lang),
    [profile.birthDate, events, nowYear, lang]
  );

  if (events.length < 3) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(story.fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="bg-gradient-to-br from-card-bg via-card-bg to-accent-gold/5 border border-accent-gold/30 rounded-2xl p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <span className="text-accent-gold">📖</span> {L[lang].storyTitle}
        </h3>
        <button
          onClick={copy}
          className="flex-shrink-0 text-[11px] bg-white border border-card-border rounded-full px-3 py-1 text-muted hover:border-accent-gold transition-colors"
        >
          {copied ? L[lang].copied : L[lang].copy}
        </button>
      </div>

      <p className="font-mincho text-sm text-foreground/90 leading-relaxed">
        {story.intro}
      </p>

      {story.chapters.map((c, i) => (
        <div key={i} className="space-y-1">
          <p className="text-xs font-bold text-accent-orange">【{c.label}】</p>
          <p className="text-sm text-foreground/85 leading-relaxed">{c.text}</p>
        </div>
      ))}

      <div className="space-y-1 pt-2 border-t border-card-border">
        <p className="text-xs font-bold text-accent-gold">{L[lang].secPatterns}</p>
        <p className="text-sm text-foreground/85 leading-relaxed">{story.patterns}</p>
      </div>
      <div className="space-y-1">
        <p className="text-xs font-bold text-accent-gold">{L[lang].secStars}</p>
        <p className="text-sm text-foreground/85 leading-relaxed">{story.stars}</p>
      </div>
      <div className="space-y-1">
        <p className="text-xs font-bold text-accent-gold">{L[lang].secNow}</p>
        <p className="text-sm text-foreground/85 leading-relaxed">{story.now}</p>
      </div>

      <p className="text-[10px] text-muted/60 leading-relaxed">{L[lang].storyFoot}</p>
    </section>
  );
}

/** あなたの9年サイクル（数秘パーソナルイヤー × 出来事）— ルールベース・API不要 */
function YearCycleSection({
  profile,
  events,
}: {
  profile: UserProfile;
  events: LifeEvent[];
}) {
  const { lang } = useI18n();
  const nowYear = new Date().getFullYear();
  const CL = lang === "ko" ? CYCLE_LABELS_KO : CYCLE_LABELS;

  const cycle = useMemo(
    () => buildYearCycle(profile.birthDate, events, nowYear, lang),
    [profile.birthDate, events, nowYear, lang]
  );

  if (events.length < 3) return null;

  const cur = cycle.slots.find((s) => s.number === cycle.currentNumber);
  const curMeaning = getPersonalYearMeaning(cycle.currentNumber, lang);

  return (
    <section className="space-y-3">
      {/* 今年の位置＋あなたの型 */}
      <div className="bg-gradient-to-br from-accent-orange/10 via-card-bg to-accent-gold/5 border border-accent-orange/25 rounded-2xl p-4 shadow-sm space-y-3">
        <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <span className="text-accent-gold">🔄</span> {L[lang].cycleTitle}
        </p>

        <div className="bg-white/60 rounded-xl px-3.5 py-3 space-y-1">
          <p className="text-[11px] text-muted">
            {lang === "ko" ? `${nowYear}년·당신은 지금` : `${nowYear}年・あなたは今`}
          </p>
          <p className="text-base font-bold text-accent-orange">
            {lang === "ko"
              ? `${cycle.currentNumber} 「${cur?.label}」의 해`
              : `${cycle.currentNumber}「${cur?.label}」の年`}
            {cycle.currentRaw !== cycle.currentNumber && (
              <span className="text-xs text-muted font-normal ml-1">
                {lang === "ko" ? `(수비 ${cycle.currentRaw})` : `（数秘${cycle.currentRaw}）`}
              </span>
            )}
          </p>
          <p className="text-xs text-foreground/80 leading-relaxed">
            {curMeaning.advice}
          </p>
        </div>

        {cur && cur.events.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] text-accent-gold font-medium">
              {lang === "ko"
                ? `과거 「${cur.label}」의 해에, 당신이 해온 일`
                : `過去の「${cur.label}」の年に、あなたがしてきたこと`}
            </p>
            {cur.events.map((ev, i) => (
              <div
                key={i}
                className="flex items-start gap-2 text-[12px] bg-white/60 rounded-lg px-3 py-1.5"
              >
                <span className="text-muted whitespace-nowrap font-medium">
                  {lang === "ko" ? `${ev.year}·${ev.age}세` : `${ev.year}・${ev.age}歳`}
                </span>
                <span className="text-foreground/85">{ev.title}</span>
              </div>
            ))}
            <p className="text-[11px] text-muted leading-relaxed pt-0.5">
              {lang === "ko"
                ? `이것이 「${cur.label}의 해」의 당신의 패턴입니다. 올해도 같은 흐름을 의식하면 흐름을 탈 수 있습니다.`
                : `これが「${cur.label}の年」のあなたの型です。今年も同じ流れを意識すると波に乗れます。`}
            </p>
          </div>
        )}
      </div>

      {/* これからのリズム */}
      <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2">
        <p className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
          <span>›</span> {L[lang].upcomingTitle}
        </p>
        <div className="space-y-1.5">
          {cycle.upcoming.map((u) => (
            <div key={u.year} className="flex items-center gap-2 text-[12px]">
              <span className="w-14 text-muted whitespace-nowrap">
                {lang === "ko" ? `${u.year}년` : `${u.year}年`}
              </span>
              <span className="font-bold text-foreground whitespace-nowrap">
                {u.number}「{CL[u.number].label}」
              </span>
              <span className="text-muted leading-tight">
                {CL[u.number].hint}
              </span>
            </div>
          ))}
        </div>
      </div>

    </section>
  );
}

/** 9年ごとの相似性マップ（サイクルを積み重ね、縦に読むと繰り返しが見える） */
function CycleMatrixSection({
  profile,
  events,
}: {
  profile: UserProfile;
  events: LifeEvent[];
}) {
  const { lang } = useI18n();
  const nowYear = new Date().getFullYear();

  const matrix = useMemo(
    () => buildCycleMatrix(profile.birthDate, events, nowYear, lang),
    [profile.birthDate, events, nowYear, lang]
  );

  if (events.length < 3) return null;

  const CONF: Record<string, { label: string; cls: string }> = {
    clear: { label: CONF_LABELS[lang].clear, cls: "bg-accent-orange text-white" },
    soft: { label: CONF_LABELS[lang].soft, cls: "bg-accent-gold/15 text-accent-gold" },
    thin: { label: CONF_LABELS[lang].thin, cls: "border border-card-border text-muted" },
  };
  const gridCols = { gridTemplateColumns: "4.2rem repeat(9, minmax(64px, 1fr))" };
  const futureRow = matrix.rows.find((r) => r.isFuture);
  const withEvents = matrix.columns.filter((c) => c.events.length > 0);

  return (
    <section className="space-y-3">
      <div className="bg-gradient-to-br from-accent-gold/10 via-card-bg to-accent-orange/5 border border-accent-gold/30 rounded-2xl p-4 shadow-sm space-y-2">
        <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <span className="text-accent-gold">🧭</span> {L[lang].matrixTitle}
        </p>
        <p className="text-[11px] text-muted leading-relaxed">{MATRIX_DESC[lang]}</p>
      </div>

      {/* マトリクス本体（横スクロール） */}
      <div className="overflow-x-auto rounded-2xl border border-card-border bg-card-bg shadow-sm">
        <div className="min-w-[640px]">
          {/* ヘッダー行 */}
          <div className="grid" style={gridCols}>
            <div className="sticky left-0 z-10 bg-card-bg border-b border-r border-card-border" />
            {matrix.columns.map((c) => (
              <div
                key={c.position}
                className="p-1.5 text-center border-b border-r border-card-border/50 bg-accent-gold/5"
              >
                <div className="text-base font-bold text-accent-orange font-mincho leading-none">
                  {c.position}
                </div>
                <div className="text-[9px] text-muted mt-0.5">{c.label}</div>
              </div>
            ))}
          </div>
          {/* サイクル行 */}
          {matrix.rows.map((row) => (
            <div key={row.startYear} className="grid" style={gridCols}>
              <div
                className={`sticky left-0 z-10 p-1.5 border-b border-r border-card-border/50 flex flex-col justify-center ${
                  row.isFuture ? "bg-accent-gold/[0.04]" : "bg-card-bg"
                }`}
              >
                <div className="text-[11px] font-bold text-foreground font-mincho tabular-nums leading-tight">
                  {String(row.startYear).slice(2)}→{String(row.endYear).slice(2)}
                </div>
                <div className="text-[8px] text-muted">
                  {lang === "ko"
                    ? `${row.ageStart}~${row.ageEnd}세`
                    : `${row.ageStart}〜${row.ageEnd}歳`}
                </div>
              </div>
              {row.cells.map((cell) => (
                <div
                  key={cell.position}
                  className={`p-1.5 border-b border-r border-card-border/40 text-[10px] leading-tight ${
                    cell.isCurrent
                      ? "bg-accent-orange/15"
                      : cell.isFuture
                      ? "bg-accent-gold/[0.03] italic"
                      : ""
                  }`}
                >
                  <div
                    className={`font-mincho font-bold tabular-nums ${
                      cell.isCurrent ? "text-accent-orange" : "text-accent-gold"
                    }`}
                  >
                    {cell.year}
                    {cell.isCurrent && (
                      <span className="ml-1 text-[8px] bg-accent-orange text-white rounded-full px-1 py-0.5 not-italic align-middle">
                        {L[lang].now}
                      </span>
                    )}
                  </div>
                  {cell.events.length > 0 ? (
                    <div className="text-foreground/80 mt-0.5">
                      {cell.events[0].title.length > 9
                        ? cell.events[0].title.slice(0, 9) + "…"
                        : cell.events[0].title}
                      {cell.events.length > 1 && (
                        <span className="text-muted">＋{cell.events.length - 1}</span>
                      )}
                    </div>
                  ) : cell.isFuture ? (
                    <div className="text-muted/70 mt-0.5">
                      {matrix.columns[cell.position - 1].label}
                    </div>
                  ) : (
                    <div className="text-muted/30 mt-0.5">—</div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="text-[10px] text-muted/70 text-center">{L[lang].scrollHint}</p>

      {/* 位置ごとの深掘り（出来事のある列のみ） */}
      {withEvents.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] text-accent-gold font-medium">{L[lang].repeatFound}</p>
          {withEvents.map((c) => (
            <div key={c.position} className="bg-card-bg border border-card-border rounded-xl p-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg font-bold text-accent-orange font-mincho leading-none">
                  {c.position}
                </span>
                <span className="text-xs font-bold text-foreground">{c.label}</span>
                <span
                  className={`ml-auto text-[9px] px-2 py-0.5 rounded-full ${CONF[c.confidence].cls}`}
                >
                  {CONF[c.confidence].label}
                </span>
              </div>
              <ul className="space-y-0.5">
                {c.events.map((ev, i) => (
                  <li key={i} className="text-[11px] text-foreground/80 leading-relaxed">
                    <span className="text-accent-gold font-medium tabular-nums">{ev.year}</span>
                    {lang === "ko" ? `(${ev.age}세)` : `（${ev.age}歳）`}
                    {ev.title}
                  </li>
                ))}
              </ul>
              {c.confidence !== "thin" && (
                <p className="text-[10px] text-muted mt-1.5 leading-relaxed">
                  {lang === "ko"
                    ? `이 「${c.label}의 해」에, 당신은 반복해서 같은 성질의 일을 해온 것 같습니다.`
                    : `この「${c.label}の年」に、あなたは繰り返し同じ質のことをしてきたようです。`}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 次の9年（未来サイクル・過去の同じ位置をヒントに） */}
      {futureRow && (
        <div className="bg-gradient-to-br from-accent-orange/10 via-card-bg to-accent-gold/5 border border-accent-orange/25 rounded-2xl p-4 shadow-sm space-y-2">
          <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <span className="text-accent-gold">✨</span>{" "}
            {lang === "ko"
              ? `다음 9년(${futureRow.startYear}~${futureRow.endYear})`
              : `次の9年（${futureRow.startYear}〜${futureRow.endYear}）`}
          </p>
          <p className="text-[11px] text-muted leading-relaxed">
            {lang === "ko"
              ? "다음 같은 위치에서는, 과거에 무엇을 해왔는지——그것이 힌트가 됩니다(단정이 아니라 경향)."
              : "次の同じ位置では、過去に何をしてきたか——それがヒントになります（断定ではなく傾向）。"}
          </p>
          <div className="space-y-1.5">
            {futureRow.cells.map((cell) => {
              const col = matrix.columns[cell.position - 1];
              return (
                <div key={cell.position} className="flex items-start gap-2 text-[11px]">
                  <span className="w-10 flex-shrink-0 font-bold text-accent-orange font-mincho tabular-nums">
                    {cell.year}
                  </span>
                  <div className="leading-tight">
                    <span className="font-bold text-foreground">
                      {cell.position}「{col.label}」
                    </span>
                    <span className="text-muted"> — {col.hint}</span>
                    {col.events.length > 0 && (
                      <div className="text-muted/80 mt-0.5">
                        {lang === "ko" ? "과거 이 위치: " : "過去のこの位置："}
                        {col.events.map((e) => e.year).join("・")}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="text-[10px] text-muted/60 text-center leading-relaxed">
        {L[lang].matrixFoot}
      </p>
    </section>
  );
}

/** 「AIで深く読み解く」の進行ステップ（経過時間で進める目安表示） */
const AI_READING_STEPS: Record<Lang, string[]> = {
  ja: ["年表を読み込む", "星のタイミングと重ねる", "強み・使命を言葉にする"],
  ko: ["연표를 읽어들이기", "별의 타이밍과 겹치기", "강점·사명을 언어로"],
};

/** 「音声でまるごと棚卸し」の進行ステップ（①抽出は実イベント、②以降は目安） */
const AI_VOICE_STEPS: Record<Lang, string[]> = {
  ja: [
    "話した内容を読み取る",
    "星・運気を重ねる",
    "人生の法則を見つける",
    "これからのアドバイスをまとめる",
  ],
  ko: [
    "이야기한 내용 읽기",
    "별·운기 겹치기",
    "인생의 법칙 찾기",
    "앞으로의 조언 정리",
  ],
};

/**
 * AI処理中の「進捗」表示。
 * 待ち時間に何が起きているかを段階で見せ、経過秒も出すことで“固まって見える”のを防ぐ。
 * activeIndex より前は完了(✓)、同じは進行中(スピナー)、後は待機。
 */
function AiProgress({
  title,
  steps,
  activeIndex,
  elapsed,
  lang,
}: {
  title: string;
  steps: string[];
  activeIndex: number;
  elapsed: number;
  lang: Lang;
}) {
  const pct = Math.min(
    100,
    Math.round(((Math.min(activeIndex, steps.length - 1) + 0.6) / steps.length) * 100)
  );
  return (
    <div className="animate-fade-up bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-accent-orange flex items-center gap-2">
          <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-accent-orange/25 border-t-accent-orange animate-spin motion-reduce:animate-none" />
          {title}
        </p>
        <span className="text-[11px] text-muted tabular-nums shrink-0">
          {L[lang].progressElapsed.replace("{s}", String(elapsed))}
        </span>
      </div>
      <ul className="space-y-2">
        {steps.map((label, i) => {
          const done = i < activeIndex;
          const active = i === activeIndex;
          return (
            <li key={i} className="flex items-center gap-2.5 text-sm">
              <span
                className={`flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                  done
                    ? "bg-accent-gold text-white"
                    : active
                    ? "bg-accent-orange/15 text-accent-orange ring-2 ring-accent-orange/40"
                    : "bg-background text-muted/50 border border-card-border"
                }`}
              >
                {done ? "✓" : i + 1}
              </span>
              <span
                className={
                  done
                    ? "text-foreground/55"
                    : active
                    ? "text-foreground font-medium"
                    : "text-muted/55"
                }
              >
                {label}
                {active && <span className="text-accent-orange">…</span>}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="h-1 rounded-full bg-background overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-accent-orange to-accent-gold rounded-full transition-all duration-700 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[11px] text-muted leading-relaxed">{L[lang].progressNote}</p>
    </div>
  );
}

/** AIによる深い読み解き（サーバー経由でClaudeを呼ぶ） */
function AiReadingSection({
  profile,
  events,
}: {
  profile: UserProfile;
  events: LifeEvent[];
}) {
  const { lang } = useI18n();
  const [reading, setReading] = useState<LifeReading | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    setReading(loadLifeReading());
  }, []);

  // 処理中は経過秒を刻む（進捗表示のステップを進める目安になる）
  useEffect(() => {
    if (!loading) return;
    const start = Date.now();
    setElapsed(0);
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(t);
  }, [loading]);

  // 単発呼び出しのため実フェーズは取れない。経過秒でステップを進める目安表示。
  const readingStep = elapsed < 6 ? 0 : elapsed < 16 ? 1 : 2;

  const enough = events.length >= 3;

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/life-reading", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profile.name,
          birthDate: profile.birthDate,
          birthTime: profile.birthTime,
          events,
          lang,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(
          data.code === "no_key"
            ? L[lang].aiPreparing
            : data.message || L[lang].aiFail
        );
        return;
      }
      const r: LifeReading = {
        ...data.reading,
        generatedAt: new Date().toISOString(),
        eventCount: events.length,
      };
      saveLifeReading(r);
      setReading(r);
    } catch {
      setError(L[lang].aiCommError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="bg-gradient-to-br from-accent-gold/10 via-card-bg to-accent-orange/5 border border-accent-gold/30 rounded-2xl p-4 shadow-sm space-y-3">
        <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <span className="text-accent-gold">✦</span> {L[lang].aiTitle}
        </p>
        <p className="text-xs text-muted leading-relaxed">{L[lang].aiDesc}</p>
        {!enough ? (
          <div className="bg-white/50 rounded-lg px-3 py-2.5 space-y-2">
            <p className="text-[11px] text-muted leading-relaxed">
              {lang === "ko"
                ? `사건이 3건 이상 모이면 읽어낼 수 있습니다(현재 ${events.length}건). 아래 「음성으로 통째로 되돌아보기」에서 말하기만 하면, 사건이 자동으로 연표에 쌓여 사용할 수 있게 됩니다.`
                : `出来事が3件以上たまると読み解けます（今 ${events.length}件）。下の「音声でまるごと棚卸し」で話すだけでも、出来事が自動で年表にたまって使えるようになります。`}
            </p>
            <button
              onClick={() =>
                document
                  .getElementById("voice-stocktake")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              className="w-full bg-accent-orange/10 text-accent-orange border border-accent-orange/30 rounded-xl py-2 text-xs font-medium hover:bg-accent-orange/15 transition-colors"
            >
              {lang === "ko" ? "🎤 음성으로 말하며 되돌아보기" : "🎤 音声で話して棚卸しする"}
            </button>
          </div>
        ) : (
          <button
            onClick={generate}
            disabled={loading}
            className="w-full bg-accent-orange text-white rounded-xl py-2.5 text-sm font-medium hover:bg-accent-orange/90 transition-colors disabled:opacity-50"
          >
            {loading
              ? L[lang].aiGenerating
              : reading
              ? L[lang].aiAgain
              : L[lang].aiGo}
          </button>
        )}
        {error && (
          <p className="text-[11px] text-danger bg-danger/5 rounded-lg px-3 py-2 leading-relaxed">
            {error}
          </p>
        )}
      </div>

      {loading && (
        <AiProgress
          title={L[lang].aiReadingTitle}
          steps={AI_READING_STEPS[lang]}
          activeIndex={readingStep}
          elapsed={elapsed}
          lang={lang}
        />
      )}

      {reading && (
        <div className="space-y-2.5">
          {AI_SECTIONS.map((s) => (
            <div
              key={s.key}
              className="animate-fade-up bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-1.5"
            >
              <p className="text-sm font-bold text-accent-orange flex items-center gap-1.5">
                <span>{s.emoji}</span> {s.labels[lang]}
              </p>
              <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-wrap">
                {reading[s.key] as string}
              </p>
            </div>
          ))}
          <p className="text-[10px] text-muted/60 text-center leading-relaxed">
            {lang === "ko"
              ? ` AI에 의한 읽어내기(참고). ${new Date(
                  reading.generatedAt
                ).toLocaleDateString("ko-KR")} 시점·${reading.eventCount}건의 사건에서 생성.`
              : ` AIによる読み解き（参考）。${new Date(
                  reading.generatedAt
                ).toLocaleDateString("ja-JP")} 時点・${reading.eventCount}件の出来事から生成。`}
          </p>
        </div>
      )}
    </section>
  );
}

function InsightCard({ insight }: { insight: ReturnType<typeof analyzeLifePatterns> }) {
  const { lang } = useI18n();
  return (
    <div className="bg-gradient-to-br from-card-bg via-card-bg to-accent-gold/5 border border-accent-gold/30 rounded-2xl p-4 shadow-sm space-y-2.5">
      <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
        <span className="text-accent-gold">🌱</span> {L[lang].insightTitle}
      </p>
      {!insight.enough && (
        <p className="text-xs text-muted leading-relaxed">
          {lang === "ko"
            ? `앞으로 ${Math.max(
                0,
                3 - insight.eventCount
              )}건 정도 사건을 적어 나가면, 반복되는 테마(인생의 버릇·과제)가 보이기 시작합니다.`
            : `あと${Math.max(
                0,
                3 - insight.eventCount
              )}件ほど出来事を書き出すと、繰り返すテーマ（人生の癖・課題）が見えてきます。`}
        </p>
      )}
      <ul className="space-y-1.5">
        {insight.tentative.map((t, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-foreground/85 leading-relaxed">
            <span className="text-accent-gold mt-0.5">✦</span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
      {insight.enough && (
        <p className="text-[10px] text-muted/70 leading-relaxed pt-1">
          {L[lang].insightFoot}
        </p>
      )}
    </div>
  );
}

function clampInt(n: unknown, lo: number, hi: number, fallback: number): number {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.round(n) : fallback;
  return Math.min(hi, Math.max(lo, v));
}

/**
 * 音声でまるごと棚卸し：自由に話した（書いた）内容を保存し、
 * AIが「時系列まとめ」「法則」「年表に追加できる出来事」に整理する。
 */
function VoiceStocktakeSection({
  profile,
  events,
  onAdded,
}: {
  profile: UserProfile;
  events: LifeEvent[];
  onAdded: () => void;
}) {
  const { lang } = useI18n();
  const [transcript, setTranscript] = useState("");
  const [result, setResult] = useState<Omit<
    LifeVoiceSummary,
    "transcript" | "updatedAt"
  > | null>(null);
  const [interim, setInterim] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addedCount, setAddedCount] = useState<number | null>(null);
  const [corrections, setCorrections] = useState("");
  const loaded = useRef(false);
  // 進捗表示：サーバーから届く実フェーズ（抽出→読み解き）と経過秒
  const [phase, setPhase] = useState<null | "extracting" | "interpreting">(null);
  const [elapsed, setElapsed] = useState(0);
  const interpretStartRef = useRef(0);

  // 処理中は経過秒を刻む
  useEffect(() => {
    if (!loading) return;
    const start = Date.now();
    setElapsed(0);
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(t);
  }, [loading]);

  // 抽出(①)はサーバーの実イベントで 0→1。読み解き(②)は長い1回なので経過で 1→2→3 と進める目安。
  const voiceStep =
    phase === "interpreting"
      ? Math.min(
          AI_VOICE_STEPS[lang].length - 1,
          1 + Math.floor((Date.now() - interpretStartRef.current) / 11000)
        )
      : 0;

  // 初回：保存済みの入力・まとめを復元
  useEffect(() => {
    const s = loadLifeVoiceSummary();
    if (s) {
      setTranscript(s.transcript ?? "");
      if (s.generatedAt) {
        setResult({
          overview: s.overview,
          timeline: s.timeline ?? [],
          laws: s.laws ?? [],
          advice: s.advice ?? [],
          extractedEvents: s.extractedEvents ?? [],
          generatedAt: s.generatedAt,
        });
      }
    }
    loaded.current = true;
  }, []);

  // 入力・まとめは、この端末に自動保存（話した内容を失わない）
  useEffect(() => {
    if (!loaded.current) return;
    if (!transcript.trim() && !result) {
      clearLifeVoiceSummary();
      return;
    }
    saveLifeVoiceSummary({
      transcript,
      overview: result?.overview ?? "",
      timeline: result?.timeline ?? [],
      laws: result?.laws ?? [],
      advice: result?.advice ?? [],
      extractedEvents: result?.extractedEvents ?? [],
      generatedAt: result?.generatedAt ?? "",
      updatedAt: new Date().toISOString(),
    });
  }, [transcript, result]);

  async function summarize(correctionText?: string) {
    if (transcript.trim().length < 10) {
      setError(
        lang === "ko"
          ? "조금 더 이야기한 내용을 입력해 주세요(10자 이상)."
          : "もう少し話した内容を入力してください（10文字以上）。"
      );
      return;
    }
    // onClick={summarize} から渡ってくるイベントを訂正文と誤認しないよう文字列だけ採用
    const corr = typeof correctionText === "string" ? correctionText.trim() : "";
    setLoading(true);
    setError(null);
    setPhase("extracting");
    interpretStartRef.current = 0;

    // サーバーから受け取った最終まとめを反映する共通処理。
    // mergeNow=true のときだけ年表へ取り込む（ストリームでは extracted 時に取り込み済み）。
    const applySummary = (
      s: Partial<Omit<LifeVoiceSummary, "transcript" | "updatedAt">> | undefined,
      mergeNow: boolean
    ) => {
      const extractedEvents = Array.isArray(s?.extractedEvents) ? s!.extractedEvents : [];
      setResult({
        overview: s?.overview ?? "",
        timeline: Array.isArray(s?.timeline) ? s!.timeline : [],
        laws: Array.isArray(s?.laws) ? s!.laws : [],
        advice: Array.isArray(s?.advice) ? s!.advice : [],
        extractedEvents,
        generatedAt: new Date().toISOString(),
      });
      // 話した内容から取り出した出来事を、そのまま年表に取り込む（重複は除外）。
      // これで音声→年表→タイムライン→グラフが一本化される。
      if (mergeNow) setAddedCount(mergeIntoTimeline(extractedEvents));
      if (corr) setCorrections(""); // 反映できたので指摘欄はクリア
    };

    try {
      const res = await fetch("/api/life-voice-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript,
          name: profile.name,
          birthDate: profile.birthDate,
          events,
          lang,
          corrections: corr || undefined,
        }),
      });

      const ctype = res.headers.get("content-type") || "";

      // エラー系（no_key・バリデーション失敗など）は従来どおり JSON で返る
      if (!ctype.includes("application/x-ndjson") || !res.body) {
        const data = await res.json().catch(() => null);
        if (!data || !data.ok) {
          setError(
            data?.code === "no_key" ? L[lang].aiPreparing : data?.message || L[lang].aiFail
          );
          return;
        }
        applySummary(data.summary, true);
        return;
      }

      // ストリーム（NDJSON）：1行1イベント。抽出が終わった瞬間に年表へ先に反映する。
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let gotTerminal = false;

      const handle = (m: {
        type?: string;
        phase?: "extracting" | "interpreting";
        events?: ExtractedLifeEvent[];
        summary?: Partial<Omit<LifeVoiceSummary, "transcript" | "updatedAt">>;
        message?: string;
      }) => {
        if (!m || typeof m !== "object") return;
        if (m.type === "phase") {
          if (m.phase === "interpreting") interpretStartRef.current = Date.now();
          setPhase(m.phase ?? null);
        } else if (m.type === "extracted") {
          const evs = Array.isArray(m.events) ? m.events : [];
          // ①抽出ぶんを先に年表へ反映（下のタイムライン・グラフが即更新）
          setAddedCount(mergeIntoTimeline(evs));
          // 途中結果として「反映した出来事」だけ先に表示（まとめ本文は読み解き後）
          setResult({
            overview: "",
            timeline: [],
            laws: [],
            advice: [],
            extractedEvents: evs,
            generatedAt: "",
          });
        } else if (m.type === "done") {
          gotTerminal = true;
          applySummary(m.summary, false); // 取り込みは extracted 時に済み
        } else if (m.type === "error") {
          gotTerminal = true;
          setError(m.message || L[lang].aiFail);
        }
      };

      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line) {
            try {
              handle(JSON.parse(line));
            } catch {
              /* 不完全な行は無視（基本は改行区切りで届く） */
            }
          }
        }
      }
      const tail = buf.trim();
      if (tail) {
        try {
          handle(JSON.parse(tail));
        } catch {
          /* ignore */
        }
      }
      if (!gotTerminal) setError(L[lang].aiCommError);
    } catch {
      setError(L[lang].aiCommError);
    } finally {
      setLoading(false);
      setPhase(null);
    }
  }

  /**
   * 抽出した出来事を本体の年表へ反映。
   * - 前回この音声まとめで入れた出来事（source:"voice"）は、いったん消して入れ直す＝作り直しで重複しない。
   * - 手入力・手修正した出来事（source 未設定 / "manual"）は消さず残す。
   * - 年＋タイトルが同じものは重複追加しない。追加件数を返す。
   */
  function mergeIntoTimeline(list: ExtractedLifeEvent[]): number {
    const current = loadLifeEvents();
    for (const e of current) {
      if (e.source === "voice") deleteLifeEvent(e.id);
    }
    const kept = current.filter((e) => e.source !== "voice");
    const seen = new Set(kept.map((e) => `${e.year}|${e.title.trim()}`));
    let count = 0;
    for (const ev of list) {
      const e: LifeEvent = {
        id: generateId(),
        year: clampInt(ev.year, 1900, 2100, new Date().getFullYear()),
        month:
          typeof ev.month === "number" && ev.month >= 1 && ev.month <= 12
            ? ev.month
            : undefined,
        title: (ev.title ?? "").trim() || (lang === "ko" ? "사건" : "出来事"),
        category: CATEGORIES.includes(ev.category) ? ev.category : "その他",
        magnitude: clampInt(ev.magnitude, 1, 3, 2),
        emotion: clampInt(ev.emotion, 1, 5, 3),
        learning: (ev.learning ?? "").trim(),
        createdAt: new Date().toISOString(),
        source: "voice",
      };
      const key = `${e.year}|${e.title}`;
      if (seen.has(key)) continue;
      seen.add(key);
      saveLifeEvent(e);
      count++;
    }
    onAdded(); // 入れ替えで年表が変わったので常に反映
    return count;
  }

  function clearAll() {
    if (!window.confirm(L[lang].voiceClearConfirm)) return;
    setTranscript("");
    setResult(null);
    setInterim("");
    setError(null);
    setAddedCount(null);
    setCorrections("");
    clearLifeVoiceSummary();
  }

  return (
    <section id="voice-stocktake" className="space-y-3 scroll-mt-20">
      <div className="bg-gradient-to-br from-accent-orange/10 via-card-bg to-accent-gold/5 border border-accent-orange/25 rounded-2xl p-4 shadow-sm space-y-3">
        <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <span className="text-accent-gold">🎙️</span> {L[lang].voiceTitle}
        </p>
        <p className="text-xs text-muted leading-relaxed">{L[lang].voiceDesc}</p>

        <div className="flex items-center justify-between">
          <span className="text-[11px] text-muted">{L[lang].micHint}</span>
          <VoiceInput
            lang={lang}
            continuous
            size="md"
            onAppend={(text) =>
              setTranscript((prev) => (prev ? prev + "\n" + text : text))
            }
            onInterim={setInterim}
          />
        </div>

        <textarea
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder={L[lang].voicePh}
          rows={6}
          className="w-full bg-background border border-card-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted/50 focus:outline-none focus:border-accent-orange resize-y leading-relaxed"
        />
        {interim && (
          <p className="text-[11px] text-accent-orange/70 -mt-1">
            {L[lang].interimLabel} {interim}
          </p>
        )}

        <div className="flex gap-2">
          <button
            onClick={() => summarize()}
            disabled={loading || transcript.trim().length < 10}
            className="flex-1 bg-accent-orange text-white rounded-xl py-2.5 text-sm font-medium hover:bg-accent-orange/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {loading
              ? L[lang].voiceSummarizing
              : result
              ? L[lang].voiceAgain
              : L[lang].voiceSummarize}
          </button>
          {(transcript.trim() || result) && (
            <button
              onClick={clearAll}
              className="px-4 bg-white border border-card-border rounded-xl py-2.5 text-xs font-medium text-muted hover:border-danger hover:text-danger transition-colors"
            >
              {L[lang].voiceClear}
            </button>
          )}
        </div>
        {error && (
          <p className="text-[11px] text-danger bg-danger/5 rounded-lg px-3 py-2 leading-relaxed">
            {error}
          </p>
        )}
      </div>

      {loading && (
        <AiProgress
          title={L[lang].voiceProgTitle}
          steps={AI_VOICE_STEPS[lang]}
          activeIndex={voiceStep}
          elapsed={elapsed}
          lang={lang}
        />
      )}

      {/* 結果：全体まとめ・時系列・法則・年表に追加できる出来事 */}
      {result && (
        <div className="space-y-2.5 animate-fade-up">
          {/* 全体のまとめ */}
          {result.overview && (
            <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-1.5">
              <p className="text-sm font-bold text-accent-orange flex items-center gap-1.5">
                <span>📝</span> {L[lang].voiceOverview}
              </p>
              <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-wrap">
                {result.overview}
              </p>
            </div>
          )}

          {/* 時系列に整理 */}
          {result.timeline.length > 0 && (
            <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2.5">
              <p className="text-sm font-bold text-accent-orange flex items-center gap-1.5">
                <span>🕒</span> {L[lang].voiceTimeline}
              </p>
              <ol className="relative border-l-2 border-accent-gold/30 ml-1.5 space-y-3">
                {result.timeline.map((it, i) => (
                  <li key={i} className="ml-3.5 relative">
                    <span className="absolute -left-[1.18rem] top-1 w-2.5 h-2.5 rounded-full bg-accent-orange ring-2 ring-white" />
                    <p className="text-[11px] font-bold text-accent-gold tabular-nums">
                      {it.when}
                    </p>
                    <p className="text-sm font-bold text-foreground leading-tight">
                      {it.title}
                    </p>
                    <p className="text-xs text-foreground/75 leading-relaxed">
                      {it.detail}
                    </p>
                    {it.stars && (
                      <p className="text-[11px] text-accent-gold/90 leading-relaxed mt-1 bg-accent-gold/5 rounded-md px-2 py-1">
                        <span className="mr-0.5">✦</span>
                        {it.stars}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* 見つかった法則 */}
          {result.laws.length > 0 && (
            <div className="bg-gradient-to-br from-card-bg via-card-bg to-accent-gold/5 border border-accent-gold/30 rounded-2xl p-4 shadow-sm space-y-2">
              <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
                <span className="text-accent-gold">🔁</span> {L[lang].voiceLaws}
              </p>
              <ul className="space-y-1.5">
                {result.laws.map((law, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-sm text-foreground/85 leading-relaxed"
                  >
                    <span className="text-accent-gold mt-0.5">✦</span>
                    <span>{law}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* これからのアドバイス（星・運気＋法則をふまえて） */}
          {result.advice.length > 0 && (
            <div className="bg-gradient-to-br from-accent-orange/10 via-card-bg to-accent-gold/5 border border-accent-orange/25 rounded-2xl p-4 shadow-sm space-y-2.5">
              <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
                <span className="text-accent-gold">🧭</span> {L[lang].voiceAdvice}
              </p>
              {result.advice.map((a, i) => (
                <div key={i} className="bg-white/60 rounded-xl px-3.5 py-2.5 space-y-0.5">
                  <p className="text-sm font-bold text-accent-orange">{a.title}</p>
                  <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-wrap">
                    {a.text}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* 話した内容から年表に取り込んだ出来事（自動・下のタイムライン＆グラフに反映） */}
          {result.extractedEvents.length > 0 ? (
            <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2.5">
              <p className="text-sm font-bold text-accent-orange flex items-center gap-1.5">
                <span>✅</span> {L[lang].voiceExtracted}
              </p>
              {addedCount !== null && (
                <p className="text-[11px] text-accent-gold bg-accent-gold/5 rounded-lg px-3 py-2 leading-relaxed">
                  {addedCount > 0
                    ? (loading ? L[lang].voiceEarlyMerged : L[lang].voiceMerged).replace(
                        "{n}",
                        String(addedCount)
                      )
                    : L[lang].voiceMergedNone}
                </p>
              )}
              {result.extractedEvents.map((ev, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 bg-background rounded-lg px-3 py-2"
                >
                  <span className="text-accent-gold mt-0.5">↳</span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground leading-tight">
                      <span className="text-accent-gold tabular-nums mr-1">
                        {ev.year}
                        {ev.month ? `.${ev.month}` : ""}
                      </span>
                      {ev.title}
                    </p>
                    {ev.learning && (
                      <p className="text-[11px] text-muted leading-relaxed mt-0.5">
                        {ev.learning}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* 年が特定できず取り込めなかったとき＝話し方のヒント */
            <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm">
              <p className="text-[12px] text-muted leading-relaxed">
                <span className="text-accent-orange font-bold">💡 </span>
                {L[lang].voiceNoEvents}
              </p>
            </div>
          )}

          {/* 気になるところをAIに伝えて直す（まとめ完成後のみ表示） */}
          {!loading && (
          <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2">
            <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
              <span className="text-accent-gold">✏️</span> {L[lang].correctTitle}
            </p>
            <p className="text-[11px] text-muted leading-relaxed">{L[lang].correctHint}</p>
            <textarea
              value={corrections}
              onChange={(e) => setCorrections(e.target.value)}
              placeholder={L[lang].correctPh}
              rows={3}
              className="w-full bg-background border border-card-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted/50 focus:outline-none focus:border-accent-orange resize-y leading-relaxed"
            />
            <button
              onClick={() => summarize(corrections)}
              disabled={loading || corrections.trim().length < 2}
              className="w-full bg-accent-orange/10 text-accent-orange border border-accent-orange/30 rounded-xl py-2 text-sm font-medium hover:bg-accent-orange/15 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {loading ? L[lang].voiceSummarizing : L[lang].correctBtn}
            </button>
          </div>
          )}

          {!loading && (
            <p className="text-[10px] text-muted/60 text-center leading-relaxed">
              {L[lang].voiceFoot}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** カテゴリごとの表示色（グラフ用） */
const CATEGORY_COLORS: Record<string, string> = {
  転機: "#f97316",
  仕事: "#06b6d4",
  家族: "#e11d48",
  人間関係: "#8b5cf6",
  健康: "#10b981",
  学び: "#eab308",
  内的気づき: "#f59e0b",
  その他: "#a0917b",
};

/**
 * グラフで実感する：棚卸しした出来事を
 * (1)感情の推移 (2)年代別の件数 (3)カテゴリ別の件数 で可視化する。
 */
function ChartsSection({
  events,
  birthYear,
}: {
  events: LifeEvent[];
  birthYear: number;
}) {
  const { lang } = useI18n();

  const sorted = useMemo(
    () =>
      [...events].sort(
        (a, b) => a.year - b.year || (a.month ?? 0) - (b.month ?? 0)
      ),
    [events]
  );

  // (1) 感情の推移
  const emotionData = useMemo(() => {
    const labels = sorted.map((e) =>
      e.month ? `${e.year}.${e.month}` : `${e.year}`
    );
    return {
      labels,
      datasets: [
        {
          // 気持ちの折れ線（点は5段階で色分け：つらい＝青〜最高＝オレンジ）
          data: sorted.map((e) => e.emotion),
          borderColor: "#f97316",
          backgroundColor: "rgba(249, 165, 80, 0.14)",
          borderWidth: 3,
          pointRadius: 5,
          pointHoverRadius: 7,
          pointBackgroundColor: sorted.map(
            (e) => EMOTION_COLORS[e.emotion] ?? "#f59e0b"
          ),
          pointBorderColor: "#ffffff",
          pointBorderWidth: 2,
          fill: true,
          tension: 0.35,
          order: 0,
        },
        {
          // 「ふつう（3）」の基準線。上＝前向き／下＝つらい が一目で分かるように。
          data: sorted.map(() => 3),
          borderColor: "rgba(160, 145, 123, 0.5)",
          borderWidth: 1.5,
          borderDash: [4, 4],
          pointRadius: 0,
          pointHoverRadius: 0,
          fill: false,
          tension: 0,
          order: 1,
        },
      ],
    };
  }, [sorted]);

  // (2) 年代別の件数
  const decadeData = useMemo(() => {
    const by = new Map<number, number>();
    for (const e of sorted) {
      const decade = Math.floor(Math.max(0, e.year - birthYear) / 10) * 10;
      by.set(decade, (by.get(decade) ?? 0) + 1);
    }
    const entries = [...by.entries()].sort((a, b) => a[0] - b[0]);
    return {
      labels: entries.map(([d]) => decadeLabel(d, lang)),
      datasets: [
        {
          data: entries.map(([, n]) => n),
          backgroundColor: "rgba(249, 115, 22, 0.75)",
          borderColor: "#f97316",
          borderWidth: 1,
          borderRadius: 6,
        },
      ],
    };
  }, [sorted, birthYear, lang]);

  // (3) カテゴリ別の件数（CATEGORIES の並び順で、1件以上あるものだけ）
  const categoryData = useMemo(() => {
    const by = new Map<string, number>();
    for (const e of sorted) by.set(e.category, (by.get(e.category) ?? 0) + 1);
    const cats = CATEGORIES.filter((c) => (by.get(c) ?? 0) > 0);
    return {
      labels: cats.map((c) => CATEGORY_LABELS[lang][c] ?? c),
      datasets: [
        {
          data: cats.map((c) => by.get(c) ?? 0),
          backgroundColor: cats.map((c) => CATEGORY_COLORS[c] ?? "#a0917b"),
          borderWidth: 0,
          borderRadius: 6,
        },
      ],
    };
  }, [sorted, lang]);

  if (events.length === 0) return null;

  const emoEmoji = (v: number) =>
    EMOTIONS.find((e) => e.value === Math.round(v))?.emoji ?? "";

  const emotionOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        min: 1,
        max: 5,
        ticks: {
          stepSize: 1,
          color: "#a0917b",
          font: { size: 11 },
          callback: (value: string | number) => emoEmoji(Number(value)),
        },
        grid: { color: "rgba(160, 145, 123, 0.15)" },
      },
      x: {
        ticks: { color: "#a0917b", font: { size: 10 } },
        grid: { display: false },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "rgba(45, 35, 25, 0.9)",
        filter: (ctx: TooltipItem<"line">) => ctx.datasetIndex === 0,
        callbacks: {
          label: (ctx: TooltipItem<"line">) => {
            const v = ctx.parsed.y ?? 0;
            const lbl = EMO_LABELS[lang][Math.round(v)] ?? "";
            return `${emoEmoji(v)} ${lbl}`;
          },
          afterLabel: (ctx: TooltipItem<"line">) =>
            sorted[ctx.dataIndex]?.title ?? "",
        },
      },
    },
  };

  const countOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          precision: 0,
          stepSize: 1,
          color: "#a0917b",
          font: { size: 11 },
        },
        grid: { color: "rgba(160, 145, 123, 0.15)" },
      },
      x: {
        ticks: { color: "#a0917b", font: { size: 11 } },
        grid: { display: false },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "rgba(45, 35, 25, 0.9)",
        callbacks: {
          label: (ctx: TooltipItem<"bar">) =>
            `${ctx.parsed.y ?? 0} ${L[lang].chartCountUnit}`,
        },
      },
    },
  };

  return (
    <section className="space-y-3">
      <div className="bg-gradient-to-br from-accent-gold/10 via-card-bg to-accent-orange/5 border border-accent-gold/30 rounded-2xl p-4 shadow-sm space-y-1">
        <p className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <span className="text-accent-gold">📊</span> {L[lang].chartsTitle}
        </p>
        <p className="text-[11px] text-muted leading-relaxed">{L[lang].chartsDesc}</p>
      </div>

      {/* (1) 感情の推移＝人生曲線 */}
      {sorted.length >= 2 && (
        <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2">
          <p className="text-sm font-bold text-accent-orange">💗 {L[lang].chartEmotion}</p>
          <p className="text-[11px] text-muted leading-relaxed">{L[lang].chartEmotionNote}</p>
          <p className="text-[10px] text-accent-gold/90 font-medium">
            {L[lang].chartEmotionAxisUp}
          </p>
          <div style={{ height: "220px" }}>
            <Line data={emotionData} options={emotionOptions} />
          </div>
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-muted/80 font-medium">
              {L[lang].chartEmotionAxisDown}
            </p>
            <span className="text-[10px] text-muted/70 flex items-center gap-1">
              <span className="inline-block w-5 border-t-2 border-dashed border-muted/50 align-middle" />
              {L[lang].chartEmotionNeutral}
            </span>
          </div>
        </div>
      )}

      {/* (2) 年代別の件数 */}
      <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2">
        <p className="text-sm font-bold text-accent-orange">📅 {L[lang].chartDecade}</p>
        <p className="text-[11px] text-muted leading-relaxed">{L[lang].chartDecadeNote}</p>
        <div style={{ height: "220px" }}>
          <Bar data={decadeData} options={countOptions} />
        </div>
      </div>

      {/* (3) カテゴリ別の件数 */}
      <div className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2">
        <p className="text-sm font-bold text-accent-orange">🗂 {L[lang].chartCategory}</p>
        <p className="text-[11px] text-muted leading-relaxed">{L[lang].chartCategoryNote}</p>
        <div style={{ height: "220px" }}>
          <Bar data={categoryData} options={countOptions} />
        </div>
      </div>

      {events.length < 5 && (
        <p className="text-[10px] text-muted/60 text-center leading-relaxed">
          {L[lang].chartsNeedMore}
        </p>
      )}
    </section>
  );
}
