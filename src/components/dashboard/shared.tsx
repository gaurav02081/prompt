"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CategoryNote, Entry } from "@/lib/types";
import { ConfidenceBadge, EvidenceList } from "../ui";

export const tooltipStyle = {
  background: "rgba(28,28,34,0.95)",
  border: "1px solid rgba(255,255,255,0.15)",
  borderRadius: 10,
  color: "#fff",
  fontSize: 12,
};

export const AXIS = { stroke: "rgba(255,255,255,0.5)", fontSize: 11, tickLine: false } as const;
export const GRID = "rgba(255,255,255,0.08)";
export const PANEL = "rounded-xl border border-white/10 bg-white/[0.06] p-4";

/** Validated dark-mode categorical palette, in fixed order. Never cycle it: fold extras into "Other". */
export const PALETTE = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23"] as const;
export const OTHER_COLOR = "rgba(255,255,255,0.35)";
/** Chart surface colour, used as the 2px gap stroke between stacked segments. */
export const SURFACE = "#1c1c22";

/** Legend with labels in text colour, not the series colour. */
export const legendProps = {
  wrapperStyle: { fontSize: 12 },
  formatter: (value: string) => <span style={{ color: "rgba(255,255,255,0.8)" }}>{value}</span>,
};

/** Fewer records than this and a category is flagged as thin evidence. */
export const THIN_THRESHOLD = 3;

export const fmtMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString([], { month: "short" });
export const fmtMonthLong = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString([], { month: "long", year: "numeric" });
export const fmtRupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const fmtHours = (minutes: number) => `${Math.round((minutes / 60) * 10) / 10} h`;

export function Tile({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent: string }) {
  return (
    <div className={PANEL}>
      <p className="text-xs font-medium uppercase tracking-wide text-white/55">{label}</p>
      <p className={`mt-1 truncate text-2xl font-semibold tabular-nums ${accent}`} title={value}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-white/55">{hint}</p>}
    </div>
  );
}

/** A captioned chart whose plot is exposed to screen readers as one image with a text summary. */
export function ChartFigure({
  title,
  hint,
  summary,
  className = "",
  height = "h-56",
  children,
}: {
  title: string;
  hint?: string;
  summary: string;
  className?: string;
  height?: string;
  children: React.ReactNode;
}) {
  return (
    <figure className={`${PANEL} ${className}`}>
      <figcaption className="text-sm font-semibold">{title}</figcaption>
      {hint && <p className="text-xs text-white/55">{hint}</p>}
      <div className={`mt-2 ${height}`} role="img" aria-label={summary || `${title}: no data`}>
        <ResponsiveContainer width="100%" height="100%">
          {children as React.ReactElement}
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/** Single-series monthly bar chart used by most category tabs. */
export function MonthlyBars<T extends { month: string }>({
  title,
  data,
  dataKey,
  name,
  color,
  format = String,
}: {
  title: string;
  data: T[];
  dataKey: keyof T & string;
  name: string;
  color: string;
  format?: (n: number) => string;
}) {
  const summary = data.map((d) => `${fmtMonth(d.month)} ${format(Number(d[dataKey]))}`).join(", ");
  if (data.length === 0) return <p className={`${PANEL} text-sm text-white/60`}>{title}: no dated records to chart.</p>;
  return (
    <ChartFigure title={title} summary={`${title}: ${summary}`}>
      <BarChart data={data as Record<string, unknown>[]} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} />
        <YAxis {...AXIS} allowDecimals={false} />
        <Tooltip
          contentStyle={tooltipStyle}
          cursor={{ fill: "rgba(255,255,255,0.05)" }}
          labelFormatter={(l) => fmtMonth(String(l))}
          formatter={(v) => format(Number(v))}
        />
        <Bar dataKey={dataKey as string} name={name} fill={color} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartFigure>
  );
}

/** The analysis takeaway for a category, with its confidence and the records it cites. */
export function CategoryNoteCard({ note, lookup }: { note: CategoryNote; lookup: Map<string, Entry> }) {
  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="font-semibold">{note.headline}</h4>
        <ConfidenceBadge value={note.confidence} />
      </div>
      <p className="mt-2 text-sm text-white/80">{note.detail}</p>
      <EvidenceList ids={note.evidence} lookup={lookup} />
    </div>
  );
}

/** Plain-language warning shown when a category has too few records to trust. */
export function ThinEvidence({ count, label }: { count: number; label: string }) {
  if (count >= THIN_THRESHOLD) return null;
  return (
    <p role="note" className="rounded-lg border border-yellow-400/40 bg-yellow-400/10 px-3 py-2 text-sm text-yellow-100">
      ⚠ Evidence is thin: only {count} {label.toLowerCase()} record{count === 1 ? "" : "s"}. Treat these numbers as a hint, not a
      conclusion.
    </p>
  );
}

/** Ranked horizontal bars as a real list, so the values are readable without the chart. */
export function RankList({ title, rows, color }: { title: string; rows: { label: string; value: number; text: string }[]; color: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className={PANEL}>
      <h4 className="text-sm font-semibold">{title}</h4>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-white/60">No labelled records yet.</p>
      ) : (
        <ol className="mt-3 space-y-2">
          {rows.map((r) => (
            <li key={r.label} className="text-sm">
              <div className="flex justify-between gap-2">
                <span className="truncate">{r.label}</span>
                <span className="tabular-nums text-white/70">{r.text}</span>
              </div>
              <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-white/10">
                <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
