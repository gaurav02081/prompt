"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import type { CategoryStats } from "@/lib/dashboard";
import { AXIS, legendProps, ChartFigure, GRID, PALETTE, RankList, Tile, fmtMonth, fmtRupees, tooltipStyle } from "./shared";

const kRupees = (v: number) => `₹${(v / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })}k`;

/** Finance tab: totals, monthly in/out, where the money went and the running total. */
export default function FinanceCharts({ f }: { f: CategoryStats["finance"] }) {
  const net = f.received - f.spent;
  const top = f.topMerchants[0];
  const cumulative = f.byMonth.map((m, i) => ({
    month: m.month,
    total: f.byMonth.slice(0, i + 1).reduce((sum, r) => sum + r.spent, 0),
  }));

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="Spent" value={fmtRupees(f.spent)} accent="text-[#ff6961]" />
        <Tile label="Received" value={fmtRupees(f.received)} accent="text-[#30d158]" />
        <Tile
          label="Net"
          value={`${net < 0 ? "−" : "+"}${fmtRupees(Math.abs(net))}`}
          accent={net < 0 ? "text-[#ff6961]" : "text-[#30d158]"}
        />
        <Tile label="Transactions" value={String(f.transactions)} accent="text-[#64b5ff]" />
        <Tile
          label="Top merchant"
          value={top?.label ?? "—"}
          hint={top ? `${fmtRupees(top.spent)} · ${top.count}×` : undefined}
          accent="text-[#ffd60a]"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {f.byType.length > 0 && (
          <ChartFigure
            title="Where the money went"
            hint="Spend by type, from merchant names · savings transfers excluded"
            height={f.byType.length > 4 ? "h-64" : "h-44"}
            summary={`Spend by type: ${f.byType.map((t) => `${t.type} ${fmtRupees(t.spent)}`).join(", ")}`}
          >
            <BarChart data={f.byType} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 4 }}>
              <CartesianGrid stroke={GRID} horizontal={false} />
              <XAxis type="number" {...AXIS} tickFormatter={kRupees} />
              <YAxis type="category" dataKey="type" {...AXIS} width={112} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.05)" }} formatter={(v) => fmtRupees(Number(v))} />
              <Bar dataKey="spent" name="Spent" fill={PALETTE[0]} radius={[0, 4, 4, 0]} barSize={14} />
            </BarChart>
          </ChartFigure>
        )}
        <RankList
          title="Top merchants by spend"
          rows={f.topMerchants.map((m) => ({ label: m.label, value: m.spent, text: `${fmtRupees(m.spent)} · ${m.count}×` }))}
          color={PALETTE[0]}
        />
      </div>
      {f.byMonth.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartFigure
            title="Spent vs received by month"
            summary={`Monthly money: ${f.byMonth.map((m) => `${fmtMonth(m.month)} spent ${fmtRupees(m.spent)}, received ${fmtRupees(m.received)}`).join("; ")}`}
          >
            <BarChart data={f.byMonth} margin={{ top: 8, right: 8, bottom: 0, left: 4 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} />
              <YAxis {...AXIS} tickFormatter={kRupees} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => fmtMonth(String(l))} formatter={(v) => fmtRupees(Number(v))} />
              <Legend {...legendProps} />
              <Bar dataKey="spent" name="Spent" fill={PALETTE[1]} radius={[4, 4, 0, 0]} />
              <Bar dataKey="received" name="Received" fill={PALETTE[2]} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartFigure>
          <ChartFigure
            title="Cumulative spend through the year"
            hint="Running total of money spent"
            summary={`Running spend: ${cumulative.map((m) => `${fmtMonth(m.month)} ${fmtRupees(m.total)}`).join(", ")}`}
          >
            <AreaChart data={cumulative} margin={{ top: 8, right: 8, bottom: 0, left: 4 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} />
              <YAxis {...AXIS} tickFormatter={kRupees} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => fmtMonth(String(l))} formatter={(v) => fmtRupees(Number(v))} />
              <Area
                dataKey="total"
                name="Spent so far"
                type="monotone"
                stroke={PALETTE[1]}
                fill={PALETTE[1]}
                fillOpacity={0.18}
                strokeWidth={2}
              />
            </AreaChart>
          </ChartFigure>
        </div>
      )}
    </>
  );
}
