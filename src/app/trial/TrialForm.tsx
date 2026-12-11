"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "./trial.module.css";

export default function TrialForm() {
  const [code, setCode] = useState("");
  const [fromLink, setFromLink] = useState(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const invite = params.get("invite");
    if (invite === null) return;
    const frame = window.requestAnimationFrame(() => {
      params.delete("invite");
      const rest = params.toString();
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search + (rest ? "#" + rest : ""));
      if (/^[a-f0-9]{20}$/.test(invite)) {
        setCode(invite);
        setFromLink(true);
      }
    });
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
      {fromLink ? <p>参加者専用リンクを確認しました。ボタンを押すと、ここから5日間の体験が始まります。</p> : <>
      <label htmlFor="trial-code">参加者専用の招待コード</label>
      <input id="trial-code" name="code" value={code} maxLength={48} required
        onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off"
        autoComplete="off" spellCheck={false} aria-describedby="trial-code-hint"
        placeholder="案内のコードを貼り付け" />
      </>}
      <small id="trial-code-hint">同じコードで入り直しても、終了日時は変わりません。</small>
      <button type="submit" className={styles.button} disabled={working || !code.trim()}>
        {working ? "確認しています…" : "5日間の無料体験を始める"}
      </button>
      {message && <p role="alert" className={styles.notice}>{message}</p>}
    </form>
  );
}
