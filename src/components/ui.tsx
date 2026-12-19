"use client";

import type { Confidence, Entry } from "@/lib/types";

const CONF_STYLE: Record<Confidence, string> = {
  strong: "bg-emerald-400/15 text-emerald-300 border-emerald-400/40",
  moderate: "bg-sky-400/15 text-sky-300 border-sky-400/40",
  thin: "bg-yellow-400/15 text-yellow-200 border-yellow-400/40",
};

const CONF_LABEL: Record<Confidence, string> = {
  strong: "Strong evidence",
  moderate: "Moderate evidence",
  thin: "Thin evidence",
};

export function ConfidenceBadge({ value }: { value: Confidence }) {
  return (
    <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${CONF_STYLE[value]}`}>{CONF_LABEL[value]}</span>
  );
}

/** Evidence citations that expand to show the exact source record. */
export function EvidenceList({ ids, lookup }: { ids: string[]; lookup: Map<string, Entry> }) {
  if (ids.length === 0) return <p className="mt-2 text-xs text-[#ffd60a]">No supporting records cited.</p>;
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-white/75 hover:text-white">
        Evidence: {ids.join(", ")} <span className="sr-only">(show source records)</span>
      </summary>
      <ul className="mt-2 space-y-1">
        {ids.map((id) => {
          const e = lookup.get(id);
          return (
            <li key={id} className="rounded-md bg-black/30 p-2 text-white/80">
              <span className="font-mono text-[#64b5ff]">{id}</span>{" "}
              {e ? (
                <>
                  <span className="text-white/55">
                    ({e.date ?? "undated"} · {e.source}
                    {e.private ? " · private" : ""})
                  </span>{" "}
                  {e.text}
                </>
              ) : (
                "Record not found"
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-white/10 bg-white/[0.06] p-5 shadow-lg shadow-black/20 ${className}`}>{children}</div>;
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" }) {
  const base =
    "rounded-lg px-4 py-1.5 text-sm font-medium shadow-sm transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";
  const style =
    variant === "primary"
      ? "bg-gradient-to-b from-[#3b8cff] to-[#0a6cff] text-white hover:brightness-110"
      : "border border-white/15 bg-white/10 text-white/90 hover:bg-white/20";
  return <button type="button" className={`${base} ${style} ${className}`} {...props} />;
}

/** Step title that receives focus on navigation, so screen-reader users hear where they are. */
export function StepHeading({
  id,
  headingRef,
  children,
}: {
  id: string;
  headingRef: React.Ref<HTMLHeadingElement>;
  children: React.ReactNode;
}) {
  return (
    <h1 id={id} ref={headingRef} tabIndex={-1} className="text-2xl font-bold">
      {children}
    </h1>
  );
}

export function BulletList({ items, className = "" }: { items: string[]; className?: string }) {
  return (
    <ul className={`mt-2 list-disc pl-5 text-sm ${className}`}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
