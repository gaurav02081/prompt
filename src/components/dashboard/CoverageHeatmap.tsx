"use client";

import { CATEGORY_META } from "@/lib/categories";
import { computeCoverage } from "@/lib/charts";
import type { Entry } from "@/lib/types";
import { PANEL, fmtMonth } from "./shared";

const EMPTY = "rgba(255,255,255,0.04)";
/** One hue, transparent to strong, so darker always means more records. */
const cellColor = (n: number, max: number) => (n === 0 ? EMPTY : `rgba(51,140,237,${(0.25 + 0.75 * (n / max)).toFixed(2)})`);

/** Category × month grid of record counts. Empty cells show where conclusions rest on less evidence. */
export default function CoverageHeatmap({ entries }: { entries: Entry[] }) {
  const { months, rows, max } = computeCoverage(entries);
  if (months.length === 0 || rows.length === 0) return null;
  const columns = `minmax(6.5rem, 9rem) repeat(${months.length}, minmax(1.25rem, 1fr))`;

  return (
    <section aria-labelledby="h-coverage" className={PANEL}>
      <h3 id="h-coverage" className="text-sm font-semibold">
        Coverage heatmap
      </h3>
      <p className="text-xs text-white/55">
        Records per category and month. Empty cells are months with no evidence: conclusions there are weaker.
      </p>

      <table className="sr-only">
        <caption>Records per category and month</caption>
        <thead>
          <tr>
            <th scope="col">Category</th>
            {months.map((m) => (
              <th key={m} scope="col">
                {fmtMonth(m)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.category}>
              <th scope="row">{CATEGORY_META[r.category].label}</th>
              {r.counts.map((n, i) => (
                <td key={months[i]}>{n}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div aria-hidden="true" className="mt-3 overflow-x-auto">
        <div className="grid min-w-[28rem] gap-1" style={{ gridTemplateColumns: columns }}>
          <span />
          {months.map((m) => (
            <span key={m} className="text-center text-[10px] text-white/55">
              {fmtMonth(m).slice(0, 3)}
            </span>
          ))}
          {rows.map((r) => {
            const meta = CATEGORY_META[r.category];
            return [
              <span key={`${r.category}-label`} className="truncate text-xs text-white/80">
                {meta.icon} {meta.label}
              </span>,
              ...r.counts.map((n, i) => (
                <span
                  key={`${r.category}-${months[i]}`}
                  title={`${meta.label} · ${fmtMonth(months[i])}: ${n} record${n === 1 ? "" : "s"}`}
                  className={`h-5 rounded-[4px] ${n === 0 ? "border border-dashed border-white/10" : ""}`}
                  style={{ background: cellColor(n, max) }}
                />
              )),
            ];
          })}
        </div>
        <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-white/55">
          <span className="h-3 w-3 rounded-[3px] border border-dashed border-white/10" style={{ background: EMPTY }} /> none
          <span className="ml-2">fewer</span>
          {[0.25, 0.5, 0.75, 1].map((o) => (
            <span key={o} className="h-3 w-3 rounded-[3px]" style={{ background: `rgba(51,140,237,${o})` }} />
          ))}
          <span>more ({max})</span>
        </div>
      </div>
    </section>
  );
}
