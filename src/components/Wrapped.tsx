"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Slide } from "@/lib/wrapped";

const SLIDE_MS = 5000;

/** Full-screen, keyboard-operable story player for the Year Wrapped slides. */
export default function Wrapped({ slides, onClose }: { slides: Slide[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const next = useCallback(() => setI((v) => Math.min(v + 1, slides.length - 1)), [slides.length]);
  const prev = useCallback(() => setI((v) => Math.max(v - 1, 0)), []);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, onClose]);

  useEffect(() => {
    if (paused || i >= slides.length - 1) return;
    const t = setTimeout(next, SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, paused, next, slides.length]);

  const s = slides[i];
  const bars = useMemo(() => slides.map((_, k) => k), [slides]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your year, Wrapped"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    >
      <div
        className={`relative flex h-[min(760px,92vh)] w-full max-w-[430px] flex-col overflow-hidden rounded-[2rem] bg-gradient-to-br ${s.bg} p-7 shadow-2xl`}
      >
        <div className="flex gap-1" aria-hidden="true">
          {bars.map((k) => (
            <div key={k} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              <div
                className={`h-full bg-white ${k < i ? "w-full" : k === i ? (paused ? "w-1/2" : "wrapped-progress") : "w-0"}`}
                key={`${k}-${i}`}
              />
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between text-sm font-semibold">
          <span>🪞 YearWise Wrapped</span>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close Wrapped"
            className="rounded-full bg-black/25 px-3 py-1 hover:bg-black/40"
          >
            ✕
          </button>
        </div>

        <div key={i} className="wrapped-slide flex flex-1 flex-col justify-center" aria-live="polite">
          <p className="text-lg font-bold uppercase tracking-wider text-white/85">{s.kicker}</p>
          <p className="mt-3 text-5xl font-black leading-[1.02] tracking-tight break-words">{s.big}</p>
          {s.list && (
            <ol className={`mt-6 space-y-2 font-extrabold ${s.list.some((item) => item.length > 18) ? "text-xl" : "text-3xl"}`}>
              {s.list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          )}
          {s.sub && <p className="mt-5 text-lg font-medium text-white/90">{s.sub}</p>}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={prev}
            disabled={i === 0}
            className="rounded-full bg-black/25 px-4 py-2 font-semibold disabled:opacity-30"
          >
            ← Back
          </button>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            className="rounded-full bg-black/25 px-4 py-2 text-sm font-semibold"
          >
            {paused ? "▶ Play" : "❚❚ Pause"}
          </button>
          {i < slides.length - 1 ? (
            <button type="button" onClick={next} className="rounded-full bg-white px-4 py-2 font-bold text-black">
              Next →
            </button>
          ) : (
            <button type="button" onClick={onClose} className="rounded-full bg-white px-4 py-2 font-bold text-black">
              Done
            </button>
          )}
        </div>
        <p className="mt-2 text-center text-xs text-white/70">
          {i + 1} / {slides.length} · ← → to navigate · space to pause
        </p>
      </div>
    </div>
  );
}
