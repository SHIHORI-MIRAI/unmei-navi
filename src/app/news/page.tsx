"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ANNOUNCEMENTS,
  announcementText,
  getSeenAnnouncementId,
  markNewsSeen,
} from "@/lib/announcements";
import { useI18n } from "@/lib/i18n/provider";
import type { Lang } from "@/lib/i18n/dict";

const L: Record<Lang, Record<string, string>> = {
  ja: {
    title: "お知らせ・更新情報",
    intro: "運命ナビの新機能・改善のお知らせです。新しい追加は上に並びます。",
    newBadge: "NEW",
    open: "見てみる →",
    empty: "お知らせはまだありません。",
  },
  ko: {
    title: "공지·업데이트 정보",
    intro: "운명내비의 새 기능·개선 소식입니다. 새로운 추가는 위에 표시됩니다.",
    newBadge: "NEW",
    open: "보러 가기 →",
    empty: "공지가 아직 없습니다.",
  },
};

export default function NewsPage() {
  const { lang } = useI18n();
  const tx = L[lang];

  // マウント時点の「最後に見たID」を控えてから既読化する。
  // こうすると「今回の訪問ではNEWバッジを見せつつ、次回からは消える」挙動になる。
  // ref ガードで、StrictMode の effect 二重実行でも初回の既読値だけを捕捉する
  //（同じ effect 内で既読化するため、ガードが無いと2回目に既読値を読んでしまう）。
  const capturedRef = useRef(false);
  const [seenAtOpen, setSeenAtOpen] = useState<string>("");

  useEffect(() => {
    if (capturedRef.current) return;
    capturedRef.current = true;
    setSeenAtOpen(getSeenAnnouncementId());
    markNewsSeen();
  }, []);

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-accent-orange flex items-center gap-2">
          <span className="text-accent-gold">🔔</span>
          {tx.title}
        </h2>
        <p className="text-xs text-muted leading-relaxed">{tx.intro}</p>
      </div>

      {ANNOUNCEMENTS.length === 0 && (
        <p className="text-sm text-muted text-center py-8">{tx.empty}</p>
      )}

      <div className="space-y-3">
        {ANNOUNCEMENTS.map((a) => {
          const { title, body, tag } = announcementText(a, lang);
          const isNew = a.id > seenAtOpen;
          return (
            <article
              key={a.id}
              className={`bg-card-bg border rounded-2xl p-4 shadow-sm space-y-2 ${
                isNew ? "border-accent-orange/40" : "border-card-border"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="flex-shrink-0 w-10 h-10 rounded-xl bg-background flex items-center justify-center text-xl">
                  {a.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] bg-accent-gold/15 text-accent-gold px-1.5 py-0.5 rounded-full">
                      {tag}
                    </span>
                    {isNew && (
                      <span className="text-[10px] bg-accent-orange text-white px-1.5 py-0.5 rounded-full font-bold">
                        {tx.newBadge}
                      </span>
                    )}
                    <span className="text-[11px] text-muted">
                      {a.date.replace(/-/g, "/")}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-foreground mt-1">
                    {title}
                  </h3>
                </div>
              </div>
              <p className="text-xs text-foreground/85 leading-relaxed whitespace-pre-wrap">
                {body}
              </p>
              {a.href && (
                <Link
                  href={a.href}
                  className="inline-block text-xs text-accent-orange font-medium hover:text-accent-light transition-colors"
                >
                  {tx.open}
                </Link>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
