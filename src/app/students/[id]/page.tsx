"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import {
  loadProfileById,
  loadReadingLogs,
  saveReadingLog,
  deleteReadingLog,
  type UserProfile,
  type PersonReadingLog,
} from "@/lib/storage";
import {
  calcNumerology,
  calcMayan,
  calcNineStar,
  calcFourPillars,
  calcSanmeigaku,
  calcPersonalMonth,
  getPersonalMonthMeaning,
  checkTenchusatsuYear,
  type NumerologyResult,
  type MayanResult,
  type NineStarResult,
  type FourPillarsResult,
  type SanmeigakuResult,
} from "@/lib/divination";
import {
  personCategoryLabel,
  personCategoryClass,
} from "@/lib/person-categories";
import { useI18n } from "@/lib/i18n/provider";
import type { Lang } from "@/lib/i18n/dict";

function genId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

/** 新規追加した機能の文言（既存の本文は日本語のまま。新規分のみ2言語化） */
const L: Record<Lang, Record<string, string>> = {
  ja: {
    compareCta: "自分と運勢を照らし合わせる",
    compatCta: "相性診断を見る",
    logsTitle: "鑑定メモ・記録",
    logsIntro: "会った日・鑑定した内容・経過を時系列で残せます。",
    logAdd: "+ 記録を追加",
    logDate: "日付",
    logTitlePh: "見出し（任意）例：初回鑑定／進捗面談",
    logContentPh: "鑑定した内容、気づき、伝えたこと、次回への宿題など",
    logSave: "保存",
    logCancel: "キャンセル",
    logEmpty: "まだ記録はありません。最初の記録を残しましょう。",
    logEdit: "編集",
    logDelete: "削除",
    logDeleteConfirm: "この記録を削除しますか？",
    logNeedContent: "内容を入力してください",
  },
  ko: {
    compareCta: "나와 운세를 비교하기",
    compatCta: "궁합 진단 보기",
    logsTitle: "감정 메모·기록",
    logsIntro: "만난 날·감정한 내용·경과를 시간순으로 남길 수 있어요.",
    logAdd: "+ 기록 추가",
    logDate: "날짜",
    logTitlePh: "제목(선택) 예: 첫 감정／진행 면담",
    logContentPh: "감정한 내용, 깨달음, 전한 말, 다음 과제 등",
    logSave: "저장",
    logCancel: "취소",
    logEmpty: "아직 기록이 없습니다. 첫 기록을 남겨보세요.",
    logEdit: "편집",
    logDelete: "삭제",
    logDeleteConfirm: "이 기록을 삭제할까요?",
    logNeedContent: "내용을 입력해 주세요",
  },
};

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

interface Calculated {
  numerology: NumerologyResult;
  mayan: MayanResult;
  nineStar: NineStarResult;
  fourPillars: FourPillarsResult;
  sanmeigaku: SanmeigakuResult;
  personalMonth: number;
  personalMonthMeaning: { theme: string; advice: string; caution: string };
  isTenchuYear: boolean;
}

function buildCalculated(profile: UserProfile): Calculated {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const personalMonth = calcPersonalMonth(profile.birthDate, year, month);
  return {
    numerology: calcNumerology(profile.birthDate),
    mayan: calcMayan(profile.birthDate),
    nineStar: calcNineStar(profile.birthDate, year),
    fourPillars: calcFourPillars(profile.birthDate, profile.birthTime),
    sanmeigaku: calcSanmeigaku(profile.birthDate),
    personalMonth,
    personalMonthMeaning: getPersonalMonthMeaning(personalMonth),
    isTenchuYear: checkTenchusatsuYear(profile.birthDate, year).isTenchusatsu,
  };
}

/** 強み・特徴を3-5個の短いキーワードで抽出 */
function extractStrengthBullets(c: Calculated): string[] {
  const set = new Set<string>();
  c.numerology.lifePathMeaning.strength
    .split(/[・、,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((s) => set.add(s));
  c.fourPillars.dayMaster.strength
    .split(/[・、,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((s) => set.add(s));
  c.sanmeigaku.mainStar.strength
    .split(/[・、,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((s) => set.add(s));
  return Array.from(set).slice(0, 6);
}

/** 伴走アドバイス（運気×天中殺×強みから） */
function buildCoachAdvice(c: Calculated): string {
  const parts: string[] = [];
  if (c.isTenchuYear) {
    parts.push(
      "今年は天中殺年。新規拡大より「学び・準備・整理」がテーマ。本人が焦っていたら『今は土台づくりの時期』と伝えると◎"
    );
  }
  parts.push(
    `今月は「${c.personalMonthMeaning.theme}」。${c.personalMonthMeaning.advice}`
  );
  parts.push(
    `強みの軸は ${c.sanmeigaku.mainStar.name}（${c.sanmeigaku.mainStar.keyword}）。${c.sanmeigaku.mainStar.personality}`
  );
  return parts.join("\n\n");
}

export default function StudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { lang } = useI18n();
  const tx = L[lang];
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loaded, setLoaded] = useState(false);

  // 鑑定メモ・記録
  const [logs, setLogs] = useState<PersonReadingLog[]>([]);
  const [showLogForm, setShowLogForm] = useState(false);
  const [logForm, setLogForm] = useState<PersonReadingLog | null>(null);
  const [logError, setLogError] = useState("");

  useEffect(() => {
    setProfile(loadProfileById(id));
    setLogs(loadReadingLogs(id));
    setLoaded(true);
  }, [id]);

  function refreshLogs() {
    setLogs(loadReadingLogs(id));
  }

  function openNewLog() {
    setLogForm({
      id: "",
      profileId: id,
      date: todayStr(),
      title: "",
      content: "",
      createdAt: new Date().toISOString(),
    });
    setLogError("");
    setShowLogForm(true);
  }

  function openEditLog(log: PersonReadingLog) {
    setLogForm({ ...log });
    setLogError("");
    setShowLogForm(true);
  }

  function handleSaveLog() {
    if (!logForm) return;
    if (!logForm.content.trim()) {
      setLogError(tx.logNeedContent);
      return;
    }
    const toSave: PersonReadingLog = {
      ...logForm,
      id: logForm.id || genId(),
      content: logForm.content.trim(),
      title: logForm.title.trim(),
      updatedAt: logForm.id ? new Date().toISOString() : undefined,
    };
    saveReadingLog(toSave);
    setShowLogForm(false);
    setLogForm(null);
    refreshLogs();
  }

  function handleDeleteLog(logId: string) {
    if (!window.confirm(tx.logDeleteConfirm)) return;
    deleteReadingLog(logId);
    refreshLogs();
  }

  const calc = useMemo<Calculated | null>(() => {
    if (!profile || !profile.birthDate) return null;
    try {
      return buildCalculated(profile);
    } catch {
      return null;
    }
  }, [profile]);

  if (!loaded) {
    return <p className="text-sm text-muted">読み込み中…</p>;
  }

  if (!profile) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted">受講生が見つかりません</p>
        <Link
          href="/students"
          className="inline-block text-sm text-accent-orange underline"
        >
          受講生一覧へ戻る
        </Link>
      </div>
    );
  }

  if (!calc) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted">
          生年月日が登録されていないため、運勢を計算できません
        </p>
        <Link
          href="/profile"
          className="inline-block text-sm text-accent-orange underline"
        >
          プロフィール設定へ
        </Link>
      </div>
    );
  }

  const age = calcAge(profile.birthDate);
  const strengths = extractStrengthBullets(calc);
  const advice = buildCoachAdvice(calc);

  return (
    <div className="space-y-6">
      {/* 印刷時のみ表示するヘッダー（鑑定シートの紙面トップ） */}
      <div className="print-show" style={{ marginBottom: "12mm" }}>
        <div style={{ borderBottom: "1px solid #999", paddingBottom: "6mm", marginBottom: "6mm" }}>
          <p style={{ fontSize: "18pt", fontWeight: 700, color: "#1a1a1a", margin: 0 }}>
            運命ナビ 鑑定シート
          </p>
          <p style={{ fontSize: "9pt", color: "#666", marginTop: "2mm" }}>
            東洋・西洋の占術を統合した参考鑑定資料 / 未来アカデミー
          </p>
        </div>
        <p style={{ fontSize: "9pt", color: "#666", margin: 0 }}>
          作成日: {new Date().toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric" })}
        </p>
      </div>

      {/* 戻る・印刷ボタン（画面表示用） */}
      <div className="no-print flex items-center justify-between">
        <Link
          href="/students"
          className="text-xs text-muted hover:text-foreground"
        >
          ← 対象者一覧
        </Link>
        <button
          onClick={() => window.print()}
          className="text-xs bg-card-bg border border-card-border text-foreground px-3 py-1.5 rounded-full hover:border-accent-orange/50 transition-colors flex items-center gap-1"
          aria-label="この鑑定結果を印刷またはPDFに保存"
        >
          🖨 印刷／PDF保存
        </button>
      </div>

      {/* ヘッダー */}
      <section className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-xl font-bold text-accent-orange">
            {profile.name || "名前未設定"}
          </h2>
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded-full ${personCategoryClass(
              profile.category
            )}`}
          >
            {personCategoryLabel(profile.category, lang)}
          </span>
          {age !== null && (
            <span className="text-xs text-muted">{age}歳</span>
          )}
          {calc.isTenchuYear && (
            <span className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">
              天中殺年
            </span>
          )}
        </div>
        <p className="text-xs text-muted">
          {profile.birthDate.replace(/-/g, "/")}
          {profile.birthTime ? ` ${profile.birthTime}` : ""}
          {profile.birthPlace ? ` / ${profile.birthPlace}` : ""}
        </p>
      </section>

      {/* 照らし合わせ導線（画面のみ） */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Link
          href={`/compare?id=${profile.id}`}
          className="text-center py-2.5 bg-accent-orange text-white rounded-xl text-sm font-medium hover:bg-accent-light transition-colors"
        >
          ♡ {tx.compareCta}
        </Link>
        <Link
          href="/compatibility"
          className="text-center py-2.5 bg-card-bg border border-card-border text-foreground rounded-xl text-sm font-medium hover:border-accent-orange/50 transition-colors"
        >
          {tx.compatCta}
        </Link>
      </div>

      {/* 基本占術プロフィール */}
      <section className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
          <span>◈</span> 占術プロフィール
        </h3>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-background rounded-lg px-3 py-2">
            <p className="text-muted text-[11px]">主星（算命学）</p>
            <p className="text-foreground font-medium">{calc.sanmeigaku.mainStar.name}</p>
            <p className="text-[11px] text-muted mt-0.5">{calc.sanmeigaku.mainStar.keyword}</p>
          </div>
          <div className="bg-background rounded-lg px-3 py-2">
            <p className="text-muted text-[11px]">日主（四柱推命）</p>
            <p className="text-foreground font-medium">
              {calc.fourPillars.dayMaster.stem}（{calc.fourPillars.dayMaster.element}）
            </p>
            <p className="text-[11px] text-muted mt-0.5">{calc.fourPillars.dayMaster.title}</p>
          </div>
          <div className="bg-background rounded-lg px-3 py-2">
            <p className="text-muted text-[11px]">本命星（九星気学）</p>
            <p className="text-foreground font-medium">{calc.nineStar.honmeisei.name}</p>
            <p className="text-[11px] text-muted mt-0.5">{calc.nineStar.honmeisei.element}</p>
          </div>
          <div className="bg-background rounded-lg px-3 py-2">
            <p className="text-muted text-[11px]">ライフパス（数秘術）</p>
            <p className="text-foreground font-medium">{calc.numerology.lifePathNumber}</p>
            <p className="text-[11px] text-muted mt-0.5">{calc.numerology.lifePathMeaning.title}</p>
          </div>
          <div className="bg-background rounded-lg px-3 py-2">
            <p className="text-muted text-[11px]">マヤ暦KIN</p>
            <p className="text-foreground font-medium">KIN {calc.mayan.kinNumber}</p>
            <p className="text-[11px] text-muted mt-0.5">{calc.mayan.solarSeal.name}</p>
          </div>
          <div className="bg-background rounded-lg px-3 py-2">
            <p className="text-muted text-[11px]">天中殺</p>
            <p className="text-foreground font-medium">{calc.sanmeigaku.tenchu.name}</p>
            <p className="text-[11px] text-muted mt-0.5">
              {calc.isTenchuYear ? "今年該当" : "今年は通常運"}
            </p>
          </div>
        </div>
      </section>

      {/* 強み */}
      <section className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
          <span>◈</span> 強みキーワード
        </h3>
        <div className="flex flex-wrap gap-2">
          {strengths.map((s) => (
            <span
              key={s}
              className="text-xs bg-accent-orange/10 text-accent-orange px-3 py-1 rounded-full"
            >
              {s}
            </span>
          ))}
        </div>
        <p className="text-xs text-muted leading-relaxed">
          {calc.sanmeigaku.mainStar.personality}
        </p>
      </section>

      {/* 今月の運勢 */}
      <section className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2">
        <h3 className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
          <span>◈</span> 今月のテーマ
        </h3>
        <p className="text-base font-medium text-foreground">
          {calc.personalMonthMeaning.theme}
        </p>
        <p className="text-xs text-foreground/80 leading-relaxed">
          ✨ {calc.personalMonthMeaning.advice}
        </p>
        <p className="text-xs text-muted leading-relaxed">
          ⚠ {calc.personalMonthMeaning.caution}
        </p>
      </section>

      {/* 伴走アドバイス */}
      <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 shadow-sm space-y-2">
        <h3 className="text-sm font-medium text-amber-700 flex items-center gap-1.5">
          <span>◈</span> 伴走者向けアドバイス
        </h3>
        <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap">
          {advice}
        </p>
      </section>

      {/* メモ */}
      {profile.note && (
        <section className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-2">
          <h3 className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
            <span>◈</span> メモ
          </h3>
          <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap">
            {profile.note}
          </p>
        </section>
      )}

      {/* 鑑定メモ・記録（時系列） */}
      <section className="bg-card-bg border border-card-border rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-accent-gold flex items-center gap-1.5">
            <span>◈</span> {tx.logsTitle}
            {logs.length > 0 && (
              <span className="text-[11px] text-muted">({logs.length})</span>
            )}
          </h3>
          {!showLogForm && (
            <button
              onClick={openNewLog}
              className="no-print text-xs bg-accent-orange text-white px-3 py-1.5 rounded-full hover:bg-accent-orange/90 transition-colors"
            >
              {tx.logAdd}
            </button>
          )}
        </div>
        <p className="text-[11px] text-muted leading-relaxed">{tx.logsIntro}</p>

        {/* 入力フォーム */}
        {showLogForm && logForm && (
          <div className="no-print bg-background border border-card-border rounded-xl p-3 space-y-2">
            <div className="flex items-center gap-2">
              <label className="text-[11px] text-muted w-10">{tx.logDate}</label>
              <input
                type="date"
                value={logForm.date}
                onChange={(e) =>
                  setLogForm((f) => (f ? { ...f, date: e.target.value } : f))
                }
                className="flex-1 bg-card-bg border border-card-border rounded-lg px-2 py-1.5 text-xs text-foreground"
              />
            </div>
            <input
              type="text"
              value={logForm.title}
              onChange={(e) =>
                setLogForm((f) => (f ? { ...f, title: e.target.value } : f))
              }
              placeholder={tx.logTitlePh}
              className="w-full bg-card-bg border border-card-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted/50"
            />
            <textarea
              value={logForm.content}
              onChange={(e) =>
                setLogForm((f) => (f ? { ...f, content: e.target.value } : f))
              }
              rows={4}
              placeholder={tx.logContentPh}
              className="w-full bg-card-bg border border-card-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted/50 resize-y"
            />
            {logError && <p className="text-[11px] text-red-600">{logError}</p>}
            <div className="flex items-center gap-2 justify-end">
              <button
                onClick={() => {
                  setShowLogForm(false);
                  setLogForm(null);
                }}
                className="text-xs text-muted hover:text-foreground px-3 py-1.5"
              >
                {tx.logCancel}
              </button>
              <button
                onClick={handleSaveLog}
                className="text-xs bg-accent-orange text-white px-4 py-1.5 rounded-full hover:bg-accent-orange/90 transition-colors"
              >
                {tx.logSave}
              </button>
            </div>
          </div>
        )}

        {/* 記録一覧 */}
        {logs.length === 0 && !showLogForm ? (
          <p className="text-xs text-muted/80 py-2">{tx.logEmpty}</p>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div
                key={log.id}
                className="bg-background border border-card-border rounded-xl p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="text-xs font-medium text-accent-orange">
                      {log.date.replace(/-/g, "/")}
                    </span>
                    {log.title && (
                      <span className="text-xs font-medium text-foreground truncate">
                        {log.title}
                      </span>
                    )}
                  </div>
                  <div className="no-print flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => openEditLog(log)}
                      className="text-[11px] text-muted hover:text-accent-orange px-1.5 py-1"
                    >
                      {tx.logEdit}
                    </button>
                    <button
                      onClick={() => handleDeleteLog(log.id)}
                      className="text-[11px] text-muted/70 hover:text-red-600 px-1.5 py-1"
                    >
                      {tx.logDelete}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap">
                  {log.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 編集導線（画面のみ） */}
      <div className="no-print pt-2">
        <Link
          href="/profile"
          className="block w-full text-center py-2.5 bg-card-bg border border-card-border rounded-xl text-sm font-medium text-foreground hover:border-accent-orange/50 transition-colors"
        >
          プロフィール・メモを編集
        </Link>
      </div>

      {/* 印刷時のフッター（免責・運営者情報） */}
      <div className="print-show" style={{ marginTop: "10mm", paddingTop: "4mm", borderTop: "1px solid #999" }}>
        <p style={{ fontSize: "8pt", color: "#666", lineHeight: 1.6, margin: 0 }}>
          ※ 本シートに記載の鑑定内容は、占術にもとづく参考情報です。医療・法律・投資・進路・結婚等の重要な判断は、必ずご自身の責任で行ってください。
        </p>
        <p style={{ fontSize: "8pt", color: "#666", lineHeight: 1.6, marginTop: "2mm" }}>
          作成: 未来アカデミー（運命ナビ） / お問い合わせ: mamaeri0617@gmail.com
        </p>
      </div>
    </div>
  );
}
