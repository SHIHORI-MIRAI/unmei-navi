"use client";

/**
 * 音声入力ボタン（Web Speech API）
 *
 * - ブラウザ内蔵の音声認識（SpeechRecognition / webkitSpeechRecognition）を使う。
 *   サーバー送信なし・無料。Chrome 系で動作。未対応ブラウザでは自動的に非表示にする。
 * - 確定したテキストは onAppend で親へ渡す（親が既存テキストへ追記する）。
 * - 認識途中の文字は onInterim で渡し、小さなプレビューに使える。
 */

import { useCallback, useEffect, useRef, useState } from "react";

// --- Web Speech API は標準の型定義に含まれないため、最小限だけ自前で宣言する ---
interface SRAlternative {
  transcript: string;
}
interface SRResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: SRAlternative;
}
interface SRResultList {
  readonly length: number;
  readonly [index: number]: SRResult;
}
interface SRResultEvent {
  readonly resultIndex: number;
  readonly results: SRResultList;
}
interface SRErrorEvent {
  readonly error: string;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SRResultEvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isVoiceInputSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export default function VoiceInput({
  lang,
  onAppend,
  onInterim,
  continuous = false,
  size = "sm",
  className = "",
}: {
  lang: "ja" | "ko";
  /** 確定テキスト（親で既存文へ追記する） */
  onAppend: (text: string) => void;
  /** 認識途中テキスト（プレビュー用・任意） */
  onInterim?: (text: string) => void;
  /** 話し続けを許可（長文のまるごと入力向け）。false は一言ずつ */
  continuous?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    setSupported(getRecognitionCtor() !== null);
    return () => {
      // アンマウント時は確実に停止（マイクを掴んだままにしない）
      try {
        recRef.current?.abort();
      } catch {
        /* noop */
      }
    };
  }, []);

  const stop = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* noop */
    }
    setListening(false);
    onInterim?.("");
  }, [onInterim]);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    try {
      recRef.current?.abort();
    } catch {
      /* noop */
    }
    const rec = new Ctor();
    rec.lang = lang === "ko" ? "ko-KR" : "ja-JP";
    rec.continuous = continuous;
    rec.interimResults = true;

    rec.onresult = (e: SRResultEvent) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = r[0]?.transcript ?? "";
        if (r.isFinal) {
          if (text.trim()) onAppend(text.trim());
        } else {
          interim += text;
        }
      }
      onInterim?.(interim);
    };
    rec.onerror = () => {
      setListening(false);
      onInterim?.("");
    };
    rec.onend = () => {
      setListening(false);
      onInterim?.("");
    };

    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [lang, continuous, onAppend, onInterim]);

  const toggle = useCallback(() => {
    if (listening) stop();
    else start();
  }, [listening, start, stop]);

  if (!supported) return null;

  const dim = size === "md" ? "h-10 px-3.5 text-sm" : "h-8 px-2.5 text-xs";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={listening}
      title={
        listening
          ? lang === "ko"
            ? "녹음 정지"
            : "音声入力を止める"
          : lang === "ko"
          ? "음성으로 입력"
          : "音声で入力"
      }
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium transition-colors ${dim} ${
        listening
          ? "border-danger bg-danger/10 text-danger animate-pulse"
          : "border-accent-gold/40 bg-accent-gold/5 text-accent-orange hover:border-accent-gold"
      } ${className}`}
    >
      <span className="leading-none">{listening ? "⏹" : "🎤"}</span>
      <span className="whitespace-nowrap">
        {listening
          ? lang === "ko"
            ? "정지"
            : "停止"
          : lang === "ko"
          ? "음성"
          : "音声"}
      </span>
    </button>
  );
}
