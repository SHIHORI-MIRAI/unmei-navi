"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { loadProfile } from "@/lib/storage";
import { hasUnseenNews } from "@/lib/announcements";
import { useI18n } from "@/lib/i18n/provider";
import LanguageSwitcher from "@/components/LanguageSwitcher";

export default function Header() {
  const pathname = usePathname();
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [hasNews, setHasNews] = useState(false);

  useEffect(() => {
    const profile = loadProfile();
    if (profile?.name) setName(profile.name);
    setHasNews(hasUnseenNews());

    // プロフィール切替時にも更新
    function onStorage() {
      const p = loadProfile();
      setName(p?.name || "");
      setHasNews(hasUnseenNews());
    }
    // お知らせを見たら赤ドットを消す
    function onNewsSeen() {
      setHasNews(hasUnseenNews());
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
    <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-sm border-b border-card-border shadow-sm">
      <div className="max-w-md mx-auto flex items-center justify-between h-14 px-4 text-foreground">
        <Link href="/" className="flex items-center gap-2">
          <span className="text-accent-gold text-xl float-slow">☽</span>
          <span className="flex flex-col leading-none">
            <span className="flex items-center gap-1.5">
              <h1 className="font-mincho text-lg font-bold text-accent-orange tracking-[0.12em]">
                運命ナビ
              </h1>
              <span className="text-accent-gold text-sm sparkle">✦</span>
            </span>
            <span className="text-accent-gold/80 text-[8px] tracking-[0.4em] mt-0.5 pl-0.5">
              UNMEI NAVI
            </span>
          </span>
        </Link>
        <div className="flex items-center gap-2.5">
          <LanguageSwitcher />
          <Link
            href="/news"
            aria-label="お知らせ"
            className="relative text-muted hover:text-accent-gold transition-colors text-base leading-none"
          >
            <span aria-hidden>🔔</span>
            {hasNews && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-accent-orange ring-2 ring-white" />
            )}
          </Link>
          <Link
            href="/students"
            className="text-muted hover:text-accent-gold transition-colors text-xs"
          >
            {t("header.targets")}
          </Link>
          <Link
            href="/profile"
            className="text-muted hover:text-accent-gold transition-colors text-sm flex items-center gap-1.5"
          >
            {name && (
              <span className="text-accent-orange font-medium text-xs max-w-[80px] truncate">
                {name}
              </span>
            )}
            {t("header.settings")}
          </Link>
        </div>
      </div>
    </header>
  );
}
