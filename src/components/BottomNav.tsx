"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/provider";
import type { DictKey } from "@/lib/i18n/dict";

type NavName = "home" | "fortune" | "goal" | "strength" | "diary";

const navItems: { href: string; labelKey: DictKey; icon: NavName }[] = [
  { href: "/", labelKey: "nav.home", icon: "home" },
  { href: "/graph", labelKey: "nav.fortune", icon: "fortune" },
  { href: "/goal", labelKey: "nav.goal", icon: "goal" },
  { href: "/analysis", labelKey: "nav.strength", icon: "strength" },
  { href: "/diary", labelKey: "nav.diary", icon: "diary" },
];

/** 金のインラインSVGアイコン（濃紺ナビ用・新規画像なし） */
function NavIcon({ name, active }: { name: NavName; active: boolean }) {
  const cls = `h-6 w-6 transition-all ${
    active
      ? "text-[#f4cf66] drop-shadow-[0_0_5px_rgba(244,207,102,0.6)]"
      : "text-[#cda544]"
  }`;
  const common = {
    viewBox: "0 0 24 24",
    className: cls,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (name) {
    case "home":
      return (
        <svg {...common}>
          <mask id="navHomeCres">
            <rect width="24" height="24" fill="black" />
            <circle cx="10" cy="12" r="7" fill="white" />
            <circle cx="14.2" cy="9.8" r="6" fill="black" />
          </mask>
          <circle cx="10" cy="12" r="7" fill="currentColor" stroke="none" mask="url(#navHomeCres)" />
          <path
            d="M15.4 6.4 L16.6 11.3 L21.5 12 L16.6 12.7 L15.4 17.6 L14.2 12.7 L9.3 12 L14.2 11.3 Z"
            fill="currentColor"
            stroke="none"
          />
          <circle cx="15.4" cy="12" r="1.1" fill="#fff6e0" stroke="none" />
        </svg>
      );
    case "fortune":
      return (
        <svg {...common}>
          <rect x="3.6" y="15" width="3.2" height="5" rx="0.7" fill="currentColor" stroke="none" />
          <rect x="9.4" y="12" width="3.2" height="8" rx="0.7" fill="currentColor" stroke="none" />
          <rect x="15.2" y="9" width="3.2" height="11" rx="0.7" fill="currentColor" stroke="none" />
          <path d="M4 13 C 8 12, 12 7.5, 17 4.6" />
          <path
            d="M18.4 2.6 L19.1 4.6 L21.1 5.3 L19.1 6 L18.4 8 L17.7 6 L15.7 5.3 L17.7 4.6 Z"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      );
    case "goal":
      return (
        <svg {...common}>
          <circle cx="11" cy="13" r="8" />
          <circle cx="11" cy="13" r="4.4" />
          <circle cx="11" cy="13" r="1.3" fill="currentColor" stroke="none" />
          <line x1="20" y1="4" x2="11.9" y2="12.1" />
          <path d="M20 4 L16.9 4.2 M20 4 L19.8 7.1" />
        </svg>
      );
    case "strength":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10.4" strokeDasharray="0.4 3.2" opacity="0.7" />
          <path
            d="M12 2.4 L13.6 10.4 L21.6 12 L13.6 13.6 L12 21.6 L10.4 13.6 L2.4 12 L10.4 10.4 Z"
            fill="currentColor"
            stroke="none"
          />
          <path
            d="M12 2.4 L13.6 10.4 L21.6 12 L13.6 13.6 L12 21.6 L10.4 13.6 L2.4 12 L10.4 10.4 Z"
            fill="currentColor"
            stroke="none"
            opacity="0.5"
            transform="rotate(45 12 12)"
          />
          <circle cx="12" cy="12" r="1.1" fill="#fff6e0" stroke="none" />
        </svg>
      );
    case "diary":
      return (
        <svg {...common}>
          <path d="M12 6.6 C 9.8 5.1, 6 4.7, 3.6 5.5 L3.6 18.5 C 6 17.7, 9.8 18.1, 12 19.6 C 14.2 18.1, 18 17.7, 20.4 18.5 L20.4 5.5 C 18 4.7, 14.2 5.1, 12 6.6 Z" />
          <path d="M12 6.6 L12 19.6" />
          <path d="M6 9.3 C 7.6 9, 9.6 9.1, 11 9.6" opacity="0.7" />
          <path d="M13 9.6 C 14.4 9.1, 16.4 9, 18 9.3" opacity="0.7" />
          <path d="M15.4 4.9 L15.4 9 L16.7 7.8 L18 9 L18 4.9" fill="currentColor" stroke="none" />
          <path
            d="M8 12 L8.4 13 L9.4 13.4 L8.4 13.8 L8 14.8 L7.6 13.8 L6.6 13.4 L7.6 13 Z"
            fill="currentColor"
            stroke="none"
            opacity="0.85"
          />
        </svg>
      );
  }
}

export default function BottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();
  if (pathname === "/unlock") return null;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 backdrop-blur-sm border-t border-[#caa24a]/45 shadow-[0_-3px_14px_rgba(0,0,0,0.35)] bg-gradient-to-b from-[#0d1333] to-[#0a0f28]">
      <div className="max-w-md md:max-w-lg mx-auto flex justify-around items-center h-16">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-xs transition-colors ${
                isActive
                  ? "text-[#f4cf66] font-medium"
                  : "text-[#e7dfce] hover:text-[#f3d784]"
              }`}
            >
              <NavIcon name={item.icon} active={isActive} />
              <span>{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
