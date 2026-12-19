"use client";

import { useRef, useState } from "react";
import type { Language } from "@/lib/types";

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

/** Dictate a question using the browser's Web Speech API. */
interface VoiceButtonProps {
  lang: Language;
  onText: (text: string) => void;
  /** Called with a user-facing message when voice input is unavailable or fails. */
  onError: (message: string) => void;
}

export default function VoiceButton({ lang, onText, onError }: VoiceButtonProps) {
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);

  function toggle() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      onError("Voice input isn't supported in this browser. Try Chrome or Safari.");
      return;
    }
    const r = new Ctor();
    r.lang = lang === "en" ? "en-IN" : "hi-IN";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => onText(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => {
      setListening(false);
      onError("Voice input stopped. Check microphone permission and try again.");
    };
    rec.current = r;
    setListening(true);
    r.start();
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={listening}
      aria-label={listening ? "Stop voice input" : "Ask by voice"}
      className={`rounded-lg px-3 text-lg ${listening ? "animate-pulse bg-[#ff453a] text-white" : "border border-white/15 bg-white/10 hover:bg-white/20"}`}
    >
      🎤
    </button>
  );
}
