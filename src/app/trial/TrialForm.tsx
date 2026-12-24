"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "./trial.module.css";

export default function TrialForm({ dec21 = false, retry = false }: { dec21?: boolean; retry?: boolean }) {
  const [code, setCode] = useState("");
  const [seminar, setSeminar] = useState("");
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const values = params.getAll("seminar");
    if (values.length !== 1 || !/^[a-f0-9]{48}$/.test(values[0])) return;
    const frame = window.requestAnimationFrame(() => setSeminar(values[0]));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  async function activate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (working) return;
    setMessage("");
    setWorking(true);
    try {
      const response = await fetch("/api/trial/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(seminar ? (retry ? { seminar, event: "1224-retry" } : dec21 ? { seminar, event: "1221" } : { seminar }) : { code }),
      });
      const result = await response.json();
      if (response.ok && result.ok) {
        window.location.replace("/");
        return;
      }
      setMessage(result.message ?? "開始できませんでした。もう一度お試しください。");
    } catch {
      setMessage("通信できませんでした。接続を確認して、もう一度お試しください。");
    }
    setWorking(false);
  }

  return (
    <form onSubmit={activate} className={styles.form}>
      {seminar ? <p>招待コードは不要です。開始ボタンを押すと、このブラウザで5日間使えます。新規開始は12月{retry ? "26" : dec21 ? "22" : "17"}日いっぱいまで（日本・韓国時間）です。</p> : <>
      <label htmlFor="trial-code">参加者専用の招待コード</label>
      <input id="trial-code" name="code" value={code} maxLength={48} required
        onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off"
        autoComplete="off" spellCheck={false} aria-describedby="trial-code-hint"
        placeholder="案内のコードを貼り付け" />
      <small id="trial-code-hint">同じコードで入り直しても、終了日時は変わりません。</small>
      </>}
      <button type="submit" className={styles.button} disabled={working || !(seminar || code.trim())}>
        {working ? "確認しています…" : (dec21 || retry) && seminar ? "運命ナビをひらく" : "5日間の無料体験を始める"}
      </button>
      {message && <p role="alert" className={styles.notice}>{message}</p>}
    </form>
  );
}
