"use client";

import type { Confidence, Entry } from "@/lib/types";

const CONF_STYLE: Record<Confidence, string> = {
  strong: "bg-emerald-400/15 text-emerald-300 border-emerald-400/40",
  moderate: "bg-sky-400/15 text-sky-300 border-sky-400/40",
  thin: "bg-amber-400/15 text-amber-200 border-amber-400/40",
};

const CONF_LABEL: Record<Confidence, string> = {
  strong: "Strong evidence",
  moderate: "Moderate evidence",
  thin: "Thin evidence",
};

export function ConfidenceBadge({ value }: { value: Confidence }) {
  return <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${CONF_STYLE[value]}`}>{CONF_LABEL[value]}</span>;
}

/** Evidence citations that expand to show the exact source record. */
export function EvidenceList({ ids, lookup }: { ids: string[]; lookup: Map<string, Entry> }) {
  if (ids.length === 0) return <p className="mt-2 text-xs text-amber-200">No supporting records cited.</p>;
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-slate-300 hover:text-white">
        Evidence: {ids.join(", ")} <span className="sr-only">(show source records)</span>
      </summary>
      <ul className="mt-2 space-y-1">
        {ids.map((id) => {
          const e = lookup.get(id);
          return (
            <li key={id} className="rounded-md bg-slate-950/70 p-2 text-slate-300">
              <span className="font-mono text-amber-300">{id}</span>{" "}
              {e ? <><span className="text-slate-400">({e.date ?? "undated"} · {e.source}{e.private ? " · private" : ""})</span> {e.text}</> : "Record not found"}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-800 bg-slate-900/80 p-5 ${className}`}>{children}</div>;
}

export function Button({ variant = "primary", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" }) {
  const base = "rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50";
  const style = variant === "primary" ? "bg-amber-300 text-slate-950 hover:bg-amber-200" : "border border-slate-700 text-slate-200 hover:bg-slate-800";
  return <button type="button" className={`${base} ${style} ${className}`} {...props} />;
}
