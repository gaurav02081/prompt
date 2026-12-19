"use client";

import type { Language } from "@/lib/types";
import { useClock } from "../useClock";

interface MenuBarProps {
  stepLabel: string;
  lang: Language;
  onLangChange: (lang: Language) => void;
  records: number;
  privateRecords: number;
  user: string;
  onSignOut: () => void;
  /** First name from me.md, shown as a greeting when known. */
  greeting?: string | null;
  onTutorial?: () => void;
}

const LANGUAGES: { value: Language; label: string }[] = [
  { value: "en", label: "🌐 English" },
  { value: "hi", label: "🇮🇳 हिंदी" },
  { value: "hinglish", label: "💬 Hinglish" },
];

const CLOCK_FORMAT: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" };

/** macOS-style menu bar: app name, AI output language, record counts, account and clock. */
export default function MenuBar({
  stepLabel,
  lang,
  onLangChange,
  records,
  privateRecords,
  user,
  onSignOut,
  greeting,
  onTutorial,
}: MenuBarProps) {
  const now = useClock();
  return (
    <header className="glass-strong fixed inset-x-0 top-0 z-40 flex h-7 items-center justify-between border-x-0 border-t-0 px-4 text-[13px]">
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="text-base leading-none">
          🪞
        </span>
        <span className="font-bold">YearWise</span>
        <span className="hidden text-white/80 sm:inline">{stepLabel}</span>
        <span className="hidden text-white/60 md:inline">Powered by Gemini</span>
        <label htmlFor="lang" className="sr-only">
          AI output language
        </label>
        <select
          id="lang"
          value={lang}
          onChange={(e) => onLangChange(e.target.value as Language)}
          className="rounded bg-white/10 px-1.5 py-0.5 text-[12px] hover:bg-white/20"
        >
          {LANGUAGES.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-4 text-white/85">
        <span className="hidden sm:inline" title="Records loaded">
          📄 {records}
        </span>
        <span className="hidden sm:inline" title="Private records">
          🔒 {privateRecords}
        </span>
        <span className="hidden md:inline">{greeting ?? user}</span>
        {onTutorial && (
          <button type="button" onClick={onTutorial} className="rounded px-1.5 hover:bg-white/15" aria-label="Open tutorial">
            ?
          </button>
        )}
        <button type="button" onClick={onSignOut} className="rounded px-1.5 hover:bg-white/15">
          Sign out
        </button>
        <span suppressHydrationWarning className="tabular-nums">
          {now?.toLocaleString([], CLOCK_FORMAT) ?? ""}
        </span>
      </div>
    </header>
  );
}
