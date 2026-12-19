"use client";

import { STEPS, type Step } from "./constants";

interface DockProps {
  step: Step;
  isLocked: (step: Step) => boolean;
  onNavigate: (step: Step) => void;
}

/** macOS-style Dock: a second, always-visible way to move between steps (works on mobile too). */
export default function Dock({ step, isLocked, onNavigate }: DockProps) {
  return (
    <nav aria-label="Dock" className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-2">
      <ul className="glass flex items-end gap-2 rounded-2xl px-3 pb-2 pt-2 shadow-2xl">
        {STEPS.map((s) => (
          <li key={s.id} className="dock-item relative">
            <button
              type="button"
              onClick={() => onNavigate(s.id)}
              disabled={isLocked(s.id)}
              aria-label={s.label}
              aria-current={step === s.id ? "step" : undefined}
              className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${s.tint} text-2xl shadow-lg ring-1 ring-white/25 disabled:cursor-not-allowed disabled:grayscale disabled:opacity-40`}
            >
              <span aria-hidden="true">{s.icon}</span>
            </button>
            <span
              aria-hidden="true"
              className="dock-tip glass-strong absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-0.5 text-xs"
            >
              {s.label}
            </span>
            <span
              aria-hidden="true"
              className={`absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${step === s.id ? "bg-white/90" : "bg-transparent"}`}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
