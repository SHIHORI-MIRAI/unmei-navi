"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

const publicPages = new Set(["/trial", "/privacy", "/terms", "/law"]);
const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export default function SeminarTimer({ children, expiry, serverNow }: { children: ReactNode; expiry: number; serverNow: number }) {
  const path = usePathname();
  const [remaining, setRemaining] = useState(Math.max(0, expiry - serverNow));
  const show = !publicPages.has(path);
  useEffect(() => {
    if (!show) return;
    const initial = Math.max(0, expiry - serverNow);
    const highResStart = performance.now();
    const wallStart = Date.now();
    let maximumElapsed = 0;
    function tick() {
      maximumElapsed = Math.max(maximumElapsed, performance.now() - highResStart, Date.now() - wallStart);
      const left = Math.max(0, initial - maximumElapsed);
      setRemaining(left);
      if (left === 0) window.location.replace("/trial?ended=1");
    }
    tick();
    const timer = window.setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
    };
  }, [expiry, serverNow, show]);

  if (!show) return children;
  if (!remaining) return <p className="mx-auto px-4 py-8 text-center">無料体験は終了しました。</p>;
  const total = Math.ceil(remaining / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor(total / 3600) % 24;
  const minutes = Math.floor(total / 60) % 60;
  const seconds = total % 60;
  return (
    <>
      <aside className="relative z-10 bg-[#573665] px-3 py-2 text-center text-white text-sm">
        <div role="timer" aria-live="off" className="tabular-nums font-bold">
          体験の残り {days}日 {hours}時間 {minutes}分 {seconds}秒
        </div>
        <div>終了：{dateFormat.format(expiry)}（日本・韓国時間）</div>
      </aside>
      {children}
    </>
  );
}
