"use client";

import { useEffect, useRef, useState } from "react";
import { clampStep, tourSteps } from "./tourSteps";

interface TourProps {
  name: string | null;
  onClose: () => void;
}

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * First-run guided tour: an accessible modal sheet (focus moves in, Tab stays inside, Esc closes,
 * focus returns to where it was) with six short steps.
 */
export default function Tour({ name, onClose }: TourProps) {
  const steps = tourSteps(name);
  const [index, setIndex] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = steps[index];
  const last = index === steps.length - 1;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    nextRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !panelRef.current) return;
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (!items.length) return;
    const first = items[0];
    const end = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      end.focus();
    } else if (!e.shiftKey && document.activeElement === end) {
      e.preventDefault();
      first.focus();
    }
  }

  function goTo(i: number) {
    setIndex(clampStep(i, steps.length));
    nextRef.current?.focus();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-3 pt-24" onKeyDown={onKeyDown}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        className="window-in glass-strong window-shadow w-full max-w-md rounded-xl p-6"
      >
        <div className="flex items-center justify-between text-xs text-white/55">
          <span>Quick tour</span>
          <span aria-live="polite">
            {index + 1} of {steps.length}
          </span>
        </div>
        <p aria-hidden="true" className="mt-4 text-3xl">
          {step.icon}
        </p>
        <h2 id="tour-title" className="mt-2 text-lg font-semibold">
          {step.title}
        </h2>
        <p id="tour-body" className="mt-1 min-h-12 text-sm text-white/75">
          {step.body}
        </p>
        <div aria-hidden="true" className="mt-5 flex justify-center gap-1.5">
          {steps.map((s, i) => (
            <span key={s.title} className={`h-1.5 w-1.5 rounded-full ${i === index ? "bg-white/90" : "bg-white/25"}`} />
          ))}
        </div>
        <div className="mt-5 flex items-center justify-between gap-2">
          <button type="button" onClick={onClose} className="rounded px-1.5 text-sm text-white/60 hover:text-white">
            Skip tour
          </button>
          <div className="flex gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={() => goTo(index - 1)}
                className="rounded-lg border border-white/15 bg-white/10 px-4 py-1.5 text-sm hover:bg-white/20"
              >
                Back
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              onClick={() => (last ? onClose() : goTo(index + 1))}
              className="rounded-lg bg-gradient-to-b from-[#3b8cff] to-[#0a6cff] px-4 py-1.5 text-sm font-medium text-white hover:brightness-110"
            >
              {last ? "Get started" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
