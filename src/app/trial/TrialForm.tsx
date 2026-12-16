"use client";

import { useState, type FormEvent } from "react";
import styles from "./trial.module.css";

export default function TrialForm() {
  const [code, setCode] = useState("");
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");

  async function activate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (working) return;
    setMessage("");
    setWorking(true);
    try {
      const response = await fetch("/api/trial/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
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
      <label htmlFor="trial-code">参加者専用の招待コード</label>
      <input id="trial-code" name="code" value={code} maxLength={48} required
        onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off"
        autoComplete="off" spellCheck={false} aria-describedby="trial-code-hint"
        placeholder="案内のコードを貼り付け" />
      <small id="trial-code-hint">同じコードで入り直しても、終了日時は変わりません。</small>
      <button type="submit" className={styles.button} disabled={working || !code.trim()}>
        {working ? "確認しています…" : "5日間の無料体験を始める"}
      </button>
      {message && <p role="alert" className={styles.notice}>{message}</p>}
    </form>
  );
}
