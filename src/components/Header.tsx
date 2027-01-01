"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { loadProfile } from "@/lib/storage";
import { unseenNewsCount } from "@/lib/announcements";
import { useI18n } from "@/lib/i18n/provider";
import LanguageSwitcher from "@/components/LanguageSwitcher";

export default function Header() {
  const pathname = usePathname();
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [newsCount, setNewsCount] = useState(0);

  useEffect(() => {
    const profile = loadProfile();
    if (profile?.name) setName(profile.name);
    setNewsCount(unseenNewsCount());

    // プロフィール切替時にも更新
    function onStorage() {
      const p = loadProfile();
      setName(p?.name || "");
      setNewsCount(unseenNewsCount());
    }
    // お知らせを見たらNEWバッジを消す
    function onNewsSeen() {
      setNewsCount(unseenNewsCount());
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("profile-changed", onStorage);
    window.addEventListener("news-seen", onNewsSeen);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("profile-changed", onStorage);
      window.removeEventListener("news-seen", onNewsSeen);
    };
  }, [pathname]);

  if (pathname === "/unlock") return null;

  return (
    <header className="sticky top-0 z-50 backdrop-blur-sm border-b border-[#caa24a]/45 shadow-md bg-gradient-to-r from-[#0a0f2b] via-[#0e1536] to-[#0a0f2b]">
      <div className="relative max-w-md md:max-w-2xl lg:max-w-3xl mx-auto flex items-center justify-between h-14 px-4 md:px-6 text-[#e9e2d2] overflow-hidden">
        {/* 背景の星座装飾 */}
        <svg
          aria-hidden
          viewBox="0 0 200 40"
          fill="none"
          className="pointer-events-none absolute left-1/2 top-1.5 -translate-x-1/2 h-7 w-60 text-[#caa24a]/40"
        >
          <polyline points="8,30 44,10 92,24 138,8 192,26" stroke="currentColor" strokeWidth="0.8" />
          <circle cx="8" cy="30" r="1.4" fill="currentColor" />
          <circle cx="44" cy="10" r="1.8" fill="currentColor" />
          <circle cx="92" cy="24" r="1.4" fill="currentColor" />
          <circle cx="138" cy="8" r="2" fill="currentColor" />
          <circle cx="192" cy="26" r="1.4" fill="currentColor" />
        </svg>

        <Link href="/" className="relative flex items-center gap-1.5 shrink-0">
          <span className="float-slow inline-flex drop-shadow-[0_0_6px_rgba(233,196,106,0.4)]">
            {/* 金の月＋コンパスのロゴ */}
            <svg viewBox="0 0 48 48" className="h-7 w-7" aria-hidden>
              <defs>
                <linearGradient id="unmeiLogoGold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#f6e0a3" />
                  <stop offset="0.5" stopColor="#d3a53c" />
                  <stop offset="1" stopColor="#b07d1e" />
                </linearGradient>
                <mask id="unmeiCrescent">
                  <rect width="48" height="48" fill="black" />
                  <circle cx="20" cy="24" r="14" fill="white" />
                  <circle cx="28.5" cy="20" r="12.5" fill="black" />
                </mask>
              </defs>
              <ellipse
                cx="24"
                cy="25"
                rx="22"
                ry="8.5"
                fill="none"
                stroke="url(#unmeiLogoGold)"
                strokeWidth="1"
                opacity="0.55"
                transform="rotate(-18 24 25)"
              />
              <circle cx="20" cy="24" r="14" fill="url(#unmeiLogoGold)" mask="url(#unmeiCrescent)" />
              <path
                d="M31 12 L33.1 21.9 L43 24 L33.1 26.1 L31 36 L28.9 26.1 L22 24 L28.9 21.9 Z"
                fill="url(#unmeiLogoGold)"
              />
              <circle cx="31" cy="24" r="2.1" fill="#fff6e0" />
              <circle cx="10" cy="13" r="1" fill="#f6e0a3" />
              <circle cx="41" cy="37" r="1.1" fill="#f6e0a3" />
            </svg>
          </span>
          <span className="flex flex-col leading-none">
            <h1 className="font-mincho text-lg font-bold tracking-[0.08em] whitespace-nowrap bg-gradient-to-b from-[#f7e3a6] via-[#e7c56d] to-[#c8982f] bg-clip-text text-transparent">
              運命ナビ
            </h1>
            <span className="text-[#c8a24a] text-[8px] tracking-[0.35em] mt-0.5 pl-0.5 whitespace-nowrap">
              UNMEI NAVI
            </span>
          </span>
        </Link>

        <div className="relative flex items-center gap-1.5 min-w-0">
          <LanguageSwitcher />
          <Link
            href="/news"
            aria-label="お知らせ"
            className={`relative flex items-center leading-none transition-colors ${
              newsCount > 0 ? "text-[#f3cc63]" : "text-[#d9b85f] hover:text-[#f3cc63]"
            }`}
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`h-[18px] w-[18px] origin-top ${newsCount > 0 ? "animate-bell" : ""}`}
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {newsCount > 0 && (
              <span
                aria-label={`新着${newsCount}件`}
                className="news-pop absolute -top-1 -right-1 h-2 w-2 rounded-full bg-accent-orange ring-2 ring-[#0e1536]"
              />
            )}
          </Link>

          <span aria-hidden className="h-5 w-px bg-[#caa24a]/40" />

          <Link
            href="/students"
            className="text-[#cbc3b2] hover:text-[#f3d784] transition-colors text-[11px] whitespace-nowrap shrink-0"
          >
            {t("header.targets")}
          </Link>
          <Link
            href="/profile"
            className="text-[#cbc3b2] hover:text-[#f3d784] transition-colors text-[11px] flex items-center gap-1 min-w-0"
          >
            {name && (
              <span className="text-white font-bold max-w-[58px] truncate">
                {name}
              </span>
            )}
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-[15px] w-[15px] text-[#d9b85f] flex-shrink-0"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            {t("header.settings")}
          </Link>
        </div>
      </div>
    </header>
  );
}
