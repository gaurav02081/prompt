"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { yearGlance, type GlanceKey } from "@/lib/charts";
import type { CategoryStats } from "@/lib/dashboard";
import type { MonthScore } from "@/lib/types";
import { AXIS, GRID, PALETTE, PANEL, fmtMonth, fmtRupees, tooltipStyle } from "./shared";

const ROWS: Record<GlanceKey, { label: string; color: string; format: (n: number) => string; tick: (n: number) => string }> = {
  energy: { label: "Energy", color: PALETTE[3], format: (n) => `${n > 0 ? "+" : ""}${n}`, tick: String },
  spent: {
    label: "₹ spent",
    color: PALETTE[1],
    format: fmtRupees,
    tick: (n) => `${(n / 1000).toLocaleString("en-IN", { maximumFractionDigits: 0 })}k`,
  },
  screenHours: { label: "Screen time", color: PALETTE[0], format: (n) => `${n} h`, tick: String },
  events: { label: "Calendar events", color: PALETTE[2], format: String, tick: String },
  photos: { label: "Photos", color: PALETTE[4], format: String, tick: String },
};

/**
 * "Your year at a glance": aligned small multiples on one shared month axis. Hovering any row
 * moves the crosshair on every row (syncId), so patterns across categories line up.
 */
export default function YearGlance({ stats, months }: { stats: CategoryStats; months?: MonthScore[] }) {
  const { data, series } = yearGlance(stats, months);
  if (data.length < 2 || series.length === 0) return null;

  return (
    <figure className={PANEL}>
      <figcaption className="text-sm font-semibold">Your year at a glance</figcaption>
      <p className="text-xs text-white/55">Each row has its own scale. Hover a month to compare every row at once.</p>
      <div className="mt-3 space-y-1">
        {series.map((key, i) => {
          const row = ROWS[key];
          const last = i === series.length - 1;
          const summary = `${row.label} by month: ${data
            .map((d) => `${fmtMonth(d.month)} ${d[key] === null ? "no score" : row.format(Number(d[key]))}`)
            .join(", ")}`;
          return (
            <div key={key} className="flex items-stretch gap-2">
              <p className="w-20 shrink-0 pt-2 text-right text-xs leading-tight text-white/70 sm:w-28">{row.label}</p>
              <div className={`min-w-0 flex-1 ${last ? "h-[118px]" : "h-[96px]"}`} role="img" aria-label={summary}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data} syncId="glance" margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} hide={!last} interval={0} />
                    <YAxis
                      {...AXIS}
                      width={40}
                      tickCount={3}
                      tickFormatter={row.tick}
                      domain={key === "energy" ? [-5, 5] : [0, "auto"]}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelFormatter={(l) => fmtMonth(String(l))}
                      formatter={(v) => (v === null || v === undefined ? "no score" : row.format(Number(v)))}
                    />
                    <Area
                      dataKey={key}
                      name={row.label}
                      type="monotone"
                      stroke={row.color}
                      strokeWidth={2}
                      fill={row.color}
                      fillOpacity={0.15}
                      dot={false}
                      activeDot={{ r: 3 }}
                      connectNulls={key === "energy"}
                      baseValue={key === "energy" ? 0 : undefined}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
