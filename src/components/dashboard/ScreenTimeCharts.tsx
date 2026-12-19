"use client";

import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import type { CategoryStats } from "@/lib/dashboard";
import {
  AXIS,
  legendProps,
  ChartFigure,
  GRID,
  OTHER_COLOR,
  PALETTE,
  PANEL,
  RankList,
  SURFACE,
  Tile,
  fmtHours,
  fmtMonth,
  tooltipStyle,
} from "./shared";

/** Screen time tab: totals, top apps and a month-by-month stack of the top 5 apps plus Other. */
export default function ScreenTimeCharts({ s }: { s: CategoryStats["screenTime"] }) {
  const avg = s.byMonth.length ? s.totalMinutes / s.byMonth.length : 0;
  const hasOther = s.byMonthApp.some((r) => Number(r.Other) > 0);
  const series = [
    ...s.apps.map((app, i) => ({ key: app, color: PALETTE[i] })),
    ...(hasOther ? [{ key: "Other", color: OTHER_COLOR }] : []),
  ];
  const data = s.byMonthApp.map((r) => {
    const row: Record<string, number | string> = { month: r.month };
    for (const { key } of series) row[key] = Math.round((Number(r[key] ?? 0) / 60) * 10) / 10;
    return row;
  });
  const summary = data.map((r) => `${fmtMonth(String(r.month))}: ${series.map(({ key }) => `${key} ${r[key]} h`).join(", ")}`).join("; ");

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Tile label="Total screen time" value={fmtHours(s.totalMinutes)} accent="text-[#64b5ff]" />
        <Tile label="Average per month" value={s.byMonth.length ? fmtHours(avg) : "—"} accent="text-[#bf5af2]" />
        <Tile
          label="Top app"
          value={s.topApps[0]?.label ?? "—"}
          hint={s.topApps[0] && fmtHours(s.topApps[0].minutes)}
          accent="text-[#ffd60a]"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <RankList
            title="Top apps by time"
            rows={s.topApps.map((a) => ({ label: a.label, value: a.minutes, text: fmtHours(a.minutes) }))}
            color={PALETTE[0]}
          />
        </div>
        {data.length > 0 && series.length > 0 ? (
          <ChartFigure
            className="lg:col-span-3"
            title="Screen time by app, month by month"
            hint="Hours per month · top 5 apps of the year, the rest as Other"
            height="h-64"
            summary={`Screen time by app: ${summary}`}
          >
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} />
              <YAxis {...AXIS} />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ fill: "rgba(255,255,255,0.05)" }}
                labelFormatter={(l) => fmtMonth(String(l))}
                formatter={(v) => `${v} h`}
              />
              <Legend {...legendProps} />
              {series.map(({ key, color }, i) => (
                <Bar
                  key={key}
                  dataKey={key}
                  name={key}
                  stackId="apps"
                  fill={color}
                  stroke={SURFACE}
                  strokeWidth={2}
                  barSize={18}
                  radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                />
              ))}
            </BarChart>
          </ChartFigure>
        ) : (
          <p className={`${PANEL} text-sm text-white/60 lg:col-span-3`}>No dated, labelled screen-time records to chart.</p>
        )}
      </div>
    </>
  );
}
