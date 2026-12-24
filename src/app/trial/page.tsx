import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { isTrialOnly, readTrialExpiry, TRIAL_COOKIE } from "@/lib/trial-access";
import { DEC21_RECEIPT, RETRY_RECEIPT } from "@/lib/seminar-shared-start";
import TrialForm from "./TrialForm";
import styles from "./trial.module.css";

export const metadata: Metadata = {
  title: "セミナー参加者限定・5日間の無料体験 | 運命ナビ",
  description: "運命ナビのセミナーに参加された方への、5日間の特別体験。",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function TrialPage({ searchParams }: { searchParams: Promise<{ entry?: string; ended?: string; event?: string }> }) {
  if (!isTrialOnly()) notFound();
  const [{ entry, ended, event }, jar] = await Promise.all([searchParams, cookies()]);
  const dec21 = event === "1221";
  const retry = event === "1224-retry";
  const receipt = retry ? RETRY_RECEIPT : dec21 ? DEC21_RECEIPT : null;
  const active = receipt ? readTrialExpiry(jar.get(receipt)?.value) && readTrialExpiry(jar.get(TRIAL_COOKIE)?.value) : readTrialExpiry(jar.get(TRIAL_COOKIE)?.value);

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="trial-title">
        <div className={styles.crest} aria-hidden="true">☽ <span>✦</span></div>
        <p className={styles.brand}>運命ナビ <span lang="en">UNMEI NAVI</span></p>
        <p className={styles.tag}>{retry ? "セミナー参加者限定｜再体験のご案内" : "年末特別企画｜セミナー参加者限定"}</p>
        <h1 id="trial-title">自分を知る、<br />5日間の無料体験</h1>
        <p className={styles.lead}>これまでを振り返りながら、<br />2027年の自分の可能性を見つける時間。</p>
      </section>
      <section className={styles.panel} aria-label="体験のご案内">
        <p className={styles.intro}>ご参加ありがとうございました。セミナーでご紹介した運命ナビを、ご自身のペースで使ってみてくださいね。</p>
        <ul className={styles.features}>
          <li><span aria-hidden="true">✦</span> 人生の棚卸し</li>
          <li><span aria-hidden="true">✦</span> 運勢グラフ</li>
          <li><span aria-hidden="true">✦</span> アストロマップ</li>
          <li><span aria-hidden="true">✦</span> わたしの取扱説明書（基本版）</li>
        </ul>
        <p className={styles.dates}>「始める」を押して体験が始まった時点から120時間。残り時間はアプリの上部に表示され、期間が終わると体験は自動で終了します。お支払いの登録・自動課金はありません。</p>
        {!active && (ended || entry) && (
          <p className={styles.notice}>{ended ? "5日間の無料体験は終了しました。ご参加ありがとうございました。" : "運命ナビを使うには有効な招待コードが必要です。"}</p>
        )}
        {active ? <Link href="/" prefetch={false} className={styles.button}>運命ナビをひらく</Link> : <TrialForm dec21={dec21} retry={retry} />}
        <p className={styles.help}>LINEから開いたときは、最初にSafariやChromeで開き直すと同じブラウザで続けやすくなります。</p>
        <p className={styles.help}>招待コードはご本人用です。ほかの方には共有しないでください。<br />AI機能を使うと、入力の一部がAIサービスに送信されます。</p>
      </section>
      <footer className={styles.footer}><a href="/terms">利用規約</a><a href="/privacy">プライバシー</a></footer>
    </div>
  );
}
