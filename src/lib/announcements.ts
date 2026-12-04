/**
 * お知らせ（更新履歴）
 *
 * アプリに機能が追加・変更されたことを、全ユーザーにその場で伝えるための
 * バンドル同梱の更新履歴。デプロイするたびに ANNOUNCEMENTS の先頭へ1件足す。
 *
 * - データは静的（バックエンド不要）。配信＝デプロイなので全ユーザーが同じ内容を見る。
 * - 「NEW（未読）」は、各自の localStorage に「最後に見たお知らせID」を保存し、
 *   最新IDの方が新しければ未読として赤ドット／NEWバッジを出す仕組み。
 * - id は "YYYY-MM-DD" を基本にし、同日複数なら "YYYY-MM-DD-2" のように連番。
 *   文字列の辞書順＝新しい/古いの順になるようにそろえる。
 */

import type { Lang } from "@/lib/i18n/dict";

export interface Announcement {
  id: string; // 並び順にもなる一意なID（基本は日付 YYYY-MM-DD）
  date: string; // 表示用の日付 YYYY-MM-DD
  icon: string; // 絵文字アイコン
  tag: { ja: string; ko: string }; // 種別ラベル（新機能・改善・有料版 など）
  title: { ja: string; ko: string };
  body: { ja: string; ko: string };
  href?: string; // その機能へのリンク（任意）
}

/** 新しい順（先頭が最新）。新しい更新はここの先頭に足す。 */
export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: "2026-12-02",
    date: "2026-12-02",
    icon: "📅",
    tag: { ja: "有料版", ko: "유료판" },
    title: {
      ja: "来年の取扱説明書（PREMIUM特典）",
      ko: "내년의 사용설명서 (PREMIUM 특전)",
    },
    body: {
      ja: "無料の「来年のあなたの運勢」をさらに掘り下げた詳細版ができました。来年の全体像と命式の根拠、12ヶ月それぞれの過ごし方（勝負月・充電月）、仕事・お金・人間関係・健康のテーマ別深掘り、具体的な行動プランまで、あなた専用の“来年の地図”に。単品980円（税込・買い切り）。「わたしの取扱説明書 PREMIUM」をご購入の方は、追加料金なしでお読みいただけます。",
      ko: "무료 '내년의 당신의 운세'를 더 깊이 파고든 상세판이 나왔습니다. 내년의 전체상과 명식의 근거, 12개월 각각의 보내는 법(승부의 달·충전의 달), 일·돈·인간관계·건강 테마별 심화, 구체적인 행동 플랜까지, 당신만의 '내년의 지도'로. 단품 980엔(세금 포함·1회 결제). '나만의 사용설명서 PREMIUM' 구매자는 추가 요금 없이 읽을 수 있습니다. (현재 일본어로 제공)",
    },
    href: "/next-year/pro",
  },
  {
    id: "2026-12-01-3",
    date: "2026-12-01",
    icon: "📖",
    tag: { ja: "新機能", ko: "새 기능" },
    title: {
      ja: "来年のあなたの運勢（全占術まとめ読み）",
      ko: "내년의 당신의 운세 (전체 점술 통합)",
    },
    body: {
      ja: "数秘・マヤ暦・九星気学・四柱推命・算命学・西洋占星術——6つの占術をまるごと統合して、来年のあなたを一つの読み物にまとめました。来年の総合エネルギー、本質的なテーマ、動き方と吉方位、いちばん活きる才能、星が照らす人生領域、一年の流れ（勝負月・充電月）まで、物語として読めます。ホーム、または「年の運勢」から開けます。",
      ko: "수비학·마야력·구성기학·사주·산명학·서양 점성술—6가지 점술을 통째로 통합해 내년의 당신을 하나의 읽을거리로 정리했습니다. 내년의 종합 에너지, 본질적인 테마, 움직이는 법과 길방위, 가장 살아나는 재능, 별이 비추는 인생 영역, 한 해의 흐름(승부의 달·충전의 달)까지 이야기로 읽을 수 있어요. 홈 또는 '연간 운세'에서 열 수 있습니다. (현재 일본어로 제공)",
    },
    href: "/next-year",
  },
  {
    id: "2026-12-01-2",
    date: "2026-12-01",
    icon: "☯",
    tag: { ja: "改善", ko: "개선" },
    title: {
      ja: "照らし合わせで「好きな二人」を選べるように",
      ko: "운세 비교에서 '원하는 두 사람'을 선택 가능",
    },
    body: {
      ja: "運勢の照らし合わせが、自分だけでなく、登録した人の中から自由に二人を選べるようになりました。受講生どうし・ご家族どうしなど、気になる組み合わせで相性と「今の運勢」を見比べられます。今の運勢には過ごし方のアドバイス、相性には占術ごとの解説も加わり、より細かく読めるようになりました。",
      ko: "운세 비교에서 본인뿐 아니라, 등록한 사람 중에서 자유롭게 두 사람을 선택할 수 있게 되었습니다. 수강생끼리·가족끼리 등 궁금한 조합으로 궁합과 '지금의 운세'를 비교할 수 있어요. 지금의 운세에는 보내는 법 조언, 궁합에는 점술별 해설이 더해져 더 자세히 볼 수 있습니다.",
    },
    href: "/compare",
  },
  {
    id: "2026-12-01",
    date: "2026-12-01",
    icon: "☯",
    tag: { ja: "新機能", ko: "새 기능" },
    title: {
      ja: "人物帳・運勢の照らし合わせ",
      ko: "인물첩·운세 비교",
    },
    body: {
      ja: "家族・知人・鑑定した方を登録して一覧（人物帳）に残せるようになりました。登録した人と自分の「今の運勢」を並べて比較したり、相性や総合の読み解きが見られます。人物ごとに鑑定メモ・記録も時系列で残せます。",
      ko: "가족·지인·감정해 드린 분을 등록해 목록(인물첩)에 남길 수 있게 되었습니다. 등록한 사람과 나의 '지금 운세'를 나란히 비교하거나 궁합·종합 풀이를 볼 수 있어요. 사람별 감정 메모·기록도 시간순으로 남길 수 있습니다.",
    },
    href: "/students",
  },
  {
    id: "2026-11-28",
    date: "2026-11-28",
    icon: "🪐",
    tag: { ja: "新機能", ko: "새 기능" },
    title: {
      ja: "西洋占星術を追加",
      ko: "서양 점성술 추가",
    },
    body: {
      ja: "出生図・12ハウスの配置・トランジット（運行中の星）・ドラゴンヘッド／テイルに対応しました。詳細画面に「星の配置の層」が加わり、ホームの「星よみ・今のあなた」から今の空も読み解けます。",
      ko: "출생 차트·12하우스 배치·트랜짓(운행 중인 별)·드래곤 헤드/테일에 대응했습니다. 상세 화면에 '별의 배치 층'이 추가되고, 홈의 '별읽기·지금의 당신'에서 지금의 하늘도 풀이할 수 있어요.",
    },
    href: "/detail",
  },
  {
    id: "2026-08-11",
    date: "2026-08-11",
    icon: "📖",
    tag: { ja: "有料版", ko: "유료판" },
    title: {
      ja: "有料版「わたしの取扱説明書 PREMIUM」",
      ko: "유료판 '나의 사용설명서 PREMIUM'",
    },
    body: {
      ja: "全20ページの、あなた専用トリセツ（AI生成）が登場しました。強み・才能・時期の活かし方をまとめて読めます。",
      ko: "전 20페이지, 당신 전용 사용설명서(AI 생성)가 등장했습니다. 강점·재능·시기 활용법을 한데 모아 읽을 수 있어요.",
    },
    href: "/premium",
  },
  {
    id: "2026-07-08",
    date: "2026-07-08",
    icon: "🌏",
    tag: { ja: "新機能", ko: "새 기능" },
    title: {
      ja: "韓国語に対応",
      ko: "한국어 지원",
    },
    body: {
      ja: "日本語／한국어 の言語切替ができるようになりました。ヘッダー上部の言語ボタンから切り替えられます。",
      ko: "일본어／한국어 언어 전환이 가능해졌습니다. 헤더 상단의 언어 버튼에서 전환할 수 있어요.",
    },
  },
  {
    id: "2026-07-03",
    date: "2026-07-03",
    icon: "📜",
    tag: { ja: "新機能", ko: "새 기능" },
    title: {
      ja: "「わたしの取扱説明書」と「人生の棚卸し」",
      ko: "'나의 사용설명서'와 '인생 되돌아보기'",
    },
    body: {
      ja: "全占術を統合したあなたのトリセツと、出来事×星の巡りで振り返る「わたしの人生物語」を追加しました。",
      ko: "모든 점술을 통합한 당신의 사용설명서와, 사건×별의 흐름으로 되돌아보는 '나의 인생 이야기'를 추가했습니다.",
    },
    href: "/manual",
  },
];

/** 言語に応じてお知らせの各テキストを取り出す小ヘルパー */
export function announcementText(
  a: Announcement,
  lang: Lang
): { title: string; body: string; tag: string } {
  return {
    title: a.title[lang] ?? a.title.ja,
    body: a.body[lang] ?? a.body.ja,
    tag: a.tag[lang] ?? a.tag.ja,
  };
}

/** 最新のお知らせID（先頭）。お知らせが無い場合は空文字 */
export function latestAnnouncementId(): string {
  return ANNOUNCEMENTS[0]?.id ?? "";
}

const SEEN_KEY = "unmei-news-seen";

/** このブラウザが「最後に見たお知らせID」。未設定なら空文字 */
export function getSeenAnnouncementId(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
}

/** お知らせを全部見たことにする（最新IDを保存）。Header等へ通知イベントも発火 */
export function markNewsSeen(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SEEN_KEY, latestAnnouncementId());
    window.dispatchEvent(new Event("news-seen"));
  } catch (e) {
    console.error("[announcements] markNewsSeen failed:", e);
  }
}

/** 個別のお知らせが未読か（最後に見たIDより新しいか） */
export function isUnseen(id: string): boolean {
  return id > getSeenAnnouncementId();
}

/** 未読のお知らせがあるか（ヘッダーの赤ドット用） */
export function hasUnseenNews(): boolean {
  const latest = latestAnnouncementId();
  if (!latest) return false;
  return latest > getSeenAnnouncementId();
}

/** 未読のお知らせ件数（NEWバッジの数字・「○件の新着」表示用） */
export function unseenNewsCount(): number {
  const seen = getSeenAnnouncementId();
  return ANNOUNCEMENTS.filter((a) => a.id > seen).length;
}
