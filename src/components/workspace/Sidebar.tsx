"use client";

import type { Mode } from "@/lib/types";
import { STEPS, type Step } from "./constants";

interface SidebarProps {
  step: Step;
  isLocked: (step: Step) => boolean;
  onNavigate: (step: Step) => void;
  records: number;
  privateRecords: number;
  analysed: boolean;
  mode: Mode;
}

/** Finder-style sidebar with the five workflow steps and status tags. */
export default function Sidebar({ step, isLocked, onNavigate, records, privateRecords, analysed, mode }: SidebarProps) {
  const tags = [
    { color: "bg-[#0a84ff]", text: `${records} records` },
    { color: "bg-[#ff453a]", text: `${privateRecords} private` },
    { color: "bg-[#30d158]", text: analysed ? "Analysed" : "Not analysed" },
    { color: "bg-[#ffd60a]", text: mode === "team" ? "Team year" : "Personal year" },
  ];
  return (
    <aside className="hidden w-56 shrink-0 flex-col gap-5 border-r border-white/10 bg-black/20 p-3 md:flex">
      <nav aria-label="Steps">
        <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-white/45">Workflow</p>
        <ul className="space-y-0.5">
          {STEPS.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onNavigate(s.id)}
                disabled={isLocked(s.id)}
                aria-current={step === s.id ? "step" : undefined}
                className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] disabled:cursor-not-allowed disabled:opacity-35 ${step === s.id ? "bg-white/20 font-semibold" : "hover:bg-white/10"}`}
              >
                <span aria-hidden="true">{s.icon}</span>
                <span>
                  {i + 1}. {s.label}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div>
        <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-white/45">Tags</p>
        <ul className="space-y-1 px-2 text-[13px] text-white/80">
          {tags.map((t) => (
            <li key={t.text} className="flex items-center gap-2">
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${t.color}`} />
              {t.text}
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-auto px-2 text-[11px] leading-snug text-white/45">
        Your data stays in this browser. Private records never reach the story.
      </p>
    </aside>
  );
}
