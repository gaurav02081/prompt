"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { computeStats } from "@/lib/dashboard";
import { redactAnalysis, redactText } from "@/lib/privacy";
import type { Analysis, Entry, Plan, Story } from "@/lib/types";

type Slide = { bg: string; kicker: string; big: string; sub?: string; list?: string[] };

const SLIDE_MS = 5000;
const fmtMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString([], { month: "long" });

/** Builds Wrapped slides from PUBLIC data only: private records, hidden insights and private words are excluded. */
export function buildSlides(entries: Entry[], analysis: Analysis, story: Story | null, plan: Plan | null, privateWords: string[]): Slide[] {
  const publicOnly = entries.filter((e) => !e.private);
  const safe = redactAnalysis(analysis, entries);
  const stats = computeStats(publicOnly, safe);
  const r = (t: string) => redactText(t, privateWords);
  const year = (publicOnly.find((e) => e.date)?.date ?? String(new Date().getFullYear())).slice(0, 4);
  const best = safe.months.reduce<(typeof safe.months)[number] | null>((a, m) => (!a || m.energy > a.energy ? m : a), null);
  const worst = safe.months.reduce<(typeof safe.months)[number] | null>((a, m) => (!a || m.energy < a.energy ? m : a), null);
  const slides: Slide[] = [
    { bg: "from-[#1db954] via-[#0f8a3e] to-[#0b3d1f]", kicker: "YearWise presents", big: `Your ${year}, Wrapped`, sub: r(story?.title ?? safe.headline) },
    { bg: "from-[#ff4b2b] via-[#ff416c] to-[#5b0c2d]", kicker: "You documented", big: `${stats.records} moments`, sub: `across ${stats.sources.length} sources and ${stats.monthsCovered} months` },
  ];
  if (best) slides.push({ bg: "from-[#f7b733] via-[#fc4a1a] to-[#4a1004]", kicker: "Your most energising month", big: fmtMonth(best.month), sub: r(best.note) });
  if (worst && worst !== best) slides.push({ bg: "from-[#4776e6] via-[#5b3fd1] to-[#1a0b3d]", kicker: "Your toughest month", big: fmtMonth(worst.month), sub: r(worst.note) });
  if (stats.topThemes.length) slides.push({ bg: "from-[#c471f5] via-[#8e2de2] to-[#2a0845]", kicker: "Your top themes", big: "On repeat", list: stats.topThemes.slice(0, 5).map((t, i) => `${i + 1}. ${r(t.word)}`) });
  const turning = safe.turningPoints[0];
  if (turning) slides.push({ bg: "from-[#00c9ff] via-[#0083b0] to-[#002f4b]", kicker: "The turning point", big: r(turning.title), sub: turning.date });
  if (safe.patterns[0]) slides.push({ bg: "from-[#ff9a9e] via-[#e0457b] to-[#3d0a24]", kicker: "Your pattern of the year", big: r(safe.patterns[0].title), sub: r(safe.patterns[0].detail) });
  slides.push({
    bg: "from-[#1db954] via-[#191414] to-black",
    kicker: plan ? "Next year, you're going to" : "That's a wrap",
    big: r(plan?.intention || story?.highlights[0] || "Here's to the next one."),
    sub: "Made honestly with YearWise · every insight backed by evidence",
  });
  return slides;
}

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
      if (e.key === " ") { e.preventDefault(); setPaused((p) => !p); }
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
    <div role="dialog" aria-modal="true" aria-label="Your year, Wrapped" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className={`relative flex h-[min(760px,92vh)] w-full max-w-[430px] flex-col overflow-hidden rounded-[2rem] bg-gradient-to-br ${s.bg} p-7 shadow-2xl`}>
        <div className="flex gap-1" aria-hidden="true">
          {bars.map((k) => (
            <div key={k} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              <div className={`h-full bg-white ${k < i ? "w-full" : k === i ? (paused ? "w-1/2" : "wrapped-progress") : "w-0"}`} key={`${k}-${i}`} />
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between text-sm font-semibold">
          <span>🪞 YearWise Wrapped</span>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close Wrapped" className="rounded-full bg-black/25 px-3 py-1 hover:bg-black/40">✕</button>
        </div>

        <div key={i} className="wrapped-slide flex flex-1 flex-col justify-center" aria-live="polite">
          <p className="text-lg font-bold uppercase tracking-wider text-white/85">{s.kicker}</p>
          <p className="mt-3 text-5xl font-black leading-[1.02] tracking-tight break-words">{s.big}</p>
          {s.list && (
            <ol className="mt-6 space-y-2 text-3xl font-extrabold">
              {s.list.map((item) => <li key={item}>{item}</li>)}
            </ol>
          )}
          {s.sub && <p className="mt-5 text-lg font-medium text-white/90">{s.sub}</p>}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={prev} disabled={i === 0} className="rounded-full bg-black/25 px-4 py-2 font-semibold disabled:opacity-30">← Back</button>
          <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={paused} className="rounded-full bg-black/25 px-4 py-2 text-sm font-semibold">{paused ? "▶ Play" : "❚❚ Pause"}</button>
          {i < slides.length - 1
            ? <button type="button" onClick={next} className="rounded-full bg-white px-4 py-2 font-bold text-black">Next →</button>
            : <button type="button" onClick={onClose} className="rounded-full bg-white px-4 py-2 font-bold text-black">Done</button>}
        </div>
        <p className="mt-2 text-center text-xs text-white/70">{i + 1} / {slides.length} · ← → to navigate · space to pause</p>
      </div>
    </div>
  );
}
