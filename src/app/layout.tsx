import type { Metadata } from "next";
import { cookies } from "next/headers";
import SeminarTimer from "@/components/SeminarTimer";
import { isTrialOnly, readTrialExpiry, TRIAL_COOKIE } from "@/lib/trial-access";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { LanguageProvider } from "@/lib/i18n/provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "運命ナビ",
  description:
    "東洋・西洋の知恵を統合して、あなただけの強み・性格・人生の流れを読み解く自己分析アプリ",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const serverNow = Date.now();
  const expiry = isTrialOnly() ? readTrialExpiry((await cookies()).get(TRIAL_COOKIE)?.value, serverNow) : null;
  const content = (
    <>
      <div className="stars" />
      <Header />
      <main className="relative z-10 flex-1 max-w-md mx-auto w-full px-4 pt-4 pb-20">{children}</main>
      <BottomNav />
    </>
  );
  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <LanguageProvider>
          {expiry ? <SeminarTimer expiry={expiry} serverNow={serverNow}>{content}</SeminarTimer> : content}
        </LanguageProvider>
      </body>
    </html>
  );
}
