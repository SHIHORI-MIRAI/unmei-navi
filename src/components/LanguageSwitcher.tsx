"use client";

import { LANGS } from "@/lib/i18n/dict";
import { useI18n } from "@/lib/i18n/provider";

/**
 * 言語切替。
 * - variant="compact": ヘッダー用の小さなトグル（🌐 日 / 한）
 * - variant="full": プロフィール等での大きめセレクター（言語名を表示）
 */
export default function LanguageSwitcher({
  variant = "compact",
}: {
  variant?: "compact" | "full";
}) {
  const { lang, setLang } = useI18n();

  if (variant === "full") {
    return (
      <div className="flex gap-2">
        {LANGS.map((l) => {
          const active = l.code === lang;
          return (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              aria-pressed={active}
              className={`flex-1 rounded-xl border py-2.5 text-sm transition-colors ${
                active
                  ? "bg-accent-orange text-white border-accent-orange"
                  : "bg-card-bg text-foreground border-card-border hover:border-accent-orange/50"
              }`}
            >
              {l.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-0.5 rounded-full border border-[#caa24a]/60 bg-white/5 pl-1.5 pr-0.5 py-0.5">
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        className="h-3.5 w-3.5 text-[#d9b85f]"
      >
        <circle cx="12" cy="12" r="9.5" />
        <line x1="2.5" y1="12" x2="21.5" y2="12" />
        <path d="M12 2.5a15 15 0 0 1 4 9.5 15 15 0 0 1-4 9.5 15 15 0 0 1-4-9.5 15 15 0 0 1 4-9.5z" />
      </svg>
      {LANGS.map((l) => {
        const active = l.code === lang;
        return (
          <button
            key={l.code}
            type="button"
            onClick={() => setLang(l.code)}
            aria-label={l.label}
            aria-pressed={active}
            className={`min-w-[22px] rounded-full px-2 py-0.5 text-[11px] font-medium leading-none transition-colors ${
              active
                ? "bg-[#ecc86f] text-[#16122e] shadow-sm"
                : "text-[#d8c79a] hover:text-[#f3d784]"
            }`}
          >
            {l.short}
          </button>
        );
      })}
    </div>
  );
}
