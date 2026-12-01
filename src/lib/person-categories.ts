/**
 * 人物カテゴリ（種別）の表示ラベル・配色の一元定義。
 *
 * dict.ts は編集禁止（並行開発・ko整合のため）なので、種別の2言語ラベルと
 * バッジ配色はここにまとめ、プロフィール／人物帳／照らし合わせ画面で共有する。
 * 新しく追加した "friend"（知人・友人）を含む5種別すべてを扱う。
 */

import type { Lang } from "@/lib/i18n/dict";
import type { ProfileCategory } from "@/lib/storage";

/** 種別の2言語ラベル */
export const PERSON_CATEGORY_LABEL: Record<Lang, Record<ProfileCategory, string>> = {
  ja: {
    self: "自分",
    family: "家族",
    friend: "知人・友人",
    student: "受講生",
    client: "顧客",
  },
  ko: {
    self: "본인",
    family: "가족",
    friend: "지인·친구",
    student: "수강생",
    client: "고객",
  },
};

/** バッジの配色（Tailwind クラス）。背景＋文字色をセットで持つ */
export const PERSON_CATEGORY_CLASS: Record<ProfileCategory, string> = {
  self: "bg-accent-gold/15 text-accent-gold",
  family: "bg-emerald-100 text-emerald-700",
  friend: "bg-violet-100 text-violet-700",
  student: "bg-sky-100 text-sky-700",
  client: "bg-rose-100 text-rose-700",
};

/** 一覧のフィルタや種別選択で使う表示順（self は人物帳では除外して使う） */
export const PERSON_CATEGORY_ORDER: ProfileCategory[] = [
  "self",
  "family",
  "friend",
  "student",
  "client",
];

export function personCategoryLabel(
  cat: ProfileCategory | undefined,
  lang: Lang
): string {
  return PERSON_CATEGORY_LABEL[lang][cat ?? "self"];
}

export function personCategoryClass(cat: ProfileCategory | undefined): string {
  return PERSON_CATEGORY_CLASS[cat ?? "self"];
}
