"use client";

import { Bar, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";
import { CATEGORY_META, type Category } from "@/lib/categories";
import type { CategoryStats, DashboardStats } from "@/lib/dashboard";
import type { Analysis } from "@/lib/types";
import { AXIS, ChartFigure, GRID, PANEL, Tile, fmtHours, fmtMonth, fmtRupees, tooltipStyle } from "./shared";

const CONF_COLORS = { strong: "#30d158", moderate: "#0a84ff", thin: "#ffd60a" };

/** The one number that best sums up each category on its overview card. */
export function keyNumber(category: Category, c: CategoryStats): string {
  switch (category) {
    case "finance":
      return `${fmtRupees(c.finance.spent)} spent`;
    case "screenTime":
      return `${fmtHours(c.screenTime.totalMinutes)} screen time`;
    case "calendar":
      return `${c.calendar.events} events`;
    case "photos":
      return `${c.photos.count} photos`;
    case "aiChats":
      return `${c.aiChats.count} chats`;
    default:
      return `${c.counts[category]} records`;
  }
}

interface OverviewProps {
  stats: DashboardStats;
  analysis: Analysis;
  categories: Category[];
  onOpen: (category: Category) => void;
}

/** Overview tab: headline KPIs, energy chart, category cards and per-category headlines. */
export default function Overview({ stats, analysis, categories, onOpen }: OverviewProps) {
  const c = stats.categories;
  const confData = (Object.keys(CONF_COLORS) as (keyof typeof CONF_COLORS)[])
    .map((k) => ({ name: k, value: stats.confidence[k] }))
    .filter((d) => d.value > 0);
  const notes = analysis.categoryNotes ?? [];
  const signed = (n: number) => `${n > 0 ? "+" : ""}${n}`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          label="Evidence records"
          value={String(stats.records)}
          hint={`${stats.sources.length} sources · ${stats.privateRecords} private`}
          accent="text-[#64b5ff]"
        />
        <Tile
          label="Average energy"
          value={stats.avgEnergy === null ? "—" : signed(stats.avgEnergy)}
          hint={`${stats.monthsCovered} months covered`}
          accent={stats.avgEnergy !== null && stats.avgEnergy < 0 ? "text-[#ff6961]" : "text-[#30d158]"}
        />
        <Tile
          label="Best · worst month"
          value={
            stats.bestMonth ? `${fmtMonth(stats.bestMonth.month)} · ${stats.worstMonth ? fmtMonth(stats.worstMonth.month) : "—"}` : "—"
          }
          hint={stats.bestMonth ? `${signed(stats.bestMonth.energy)} vs ${stats.worstMonth?.energy ?? ""}` : undefined}
          accent="text-[#ffd60a]"
        />
        <Tile
          label="Evidence coverage"
          value={`${stats.evidenceCoverage}%`}
          hint={`${stats.insights} insights cite your records`}
          accent="text-[#bf5af2]"
        />
      </div>

      <section aria-labelledby="h-by-cat">
        <h3 id="h-by-cat" className="mb-2 text-sm font-semibold">
          Your year by category
        </h3>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map((cat) => (
            <li key={cat}>
              <button
                type="button"
                onClick={() => onOpen(cat)}
                className={`${PANEL} w-full text-left transition hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#0a84ff]`}
              >
                <span aria-hidden="true" className="text-2xl">
                  {CATEGORY_META[cat].icon}
                </span>
                <span className="mt-1 block font-semibold">{CATEGORY_META[cat].label}</span>
                <span className="block text-sm tabular-nums text-white/80">{keyNumber(cat, c)}</span>
                <span className="block text-xs text-white/55">
                  {c.counts[cat]} record{c.counts[cat] === 1 ? "" : "s"} · open tab
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {notes.length > 0 && (
        <section aria-labelledby="h-cat-notes" className={PANEL}>
          <h3 id="h-cat-notes" className="text-sm font-semibold">
            Headlines by category
          </h3>
          <ul className="mt-2 space-y-1.5 text-sm text-white/85">
            {notes.map((n) => (
              <li key={n.category}>
                <span aria-hidden="true">{CATEGORY_META[n.category].icon} </span>
                <strong>{CATEGORY_META[n.category].label}:</strong> {n.headline}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartFigure
          className="lg:col-span-2"
          title="Energy vs activity by month"
          hint="Bars: records logged · line: energy (−5 draining to +5 energising)"
          summary={`Energy by month: ${stats.activity.map((a) => `${a.month} ${a.energy ?? "no score"}`).join(", ")}`}
        >
          <ComposedChart data={stats.activity} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} />
            <YAxis yAxisId="r" {...AXIS} allowDecimals={false} />
            <YAxis yAxisId="e" orientation="right" domain={[-5, 5]} {...AXIS} />
            <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => fmtMonth(String(l))} />
            <Bar yAxisId="r" dataKey="records" name="Records" fill="rgba(100,181,255,0.35)" radius={[4, 4, 0, 0]} />
            <Line
              yAxisId="e"
              dataKey="energy"
              name="Energy"
              stroke="#ff9f0a"
              strokeWidth={3}
              dot={{ r: 4, fill: "#ff9f0a" }}
              connectNulls
              type="monotone"
            />
          </ComposedChart>
        </ChartFigure>

        <div>
          <ChartFigure
            title="How solid are the insights?"
            height="h-40"
            summary={`Confidence: ${confData.map((d) => `${d.value} ${d.name}`).join(", ")}`}
          >
            <PieChart>
              <Pie data={confData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={64} paddingAngle={3} stroke="none">
                {confData.map((d) => (
                  <Cell key={d.name} fill={CONF_COLORS[d.name as keyof typeof CONF_COLORS]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
            </PieChart>
          </ChartFigure>
          <ul className="mt-2 flex justify-center gap-3 text-xs text-white/75">
            {confData.map((d) => (
              <li key={d.name} className="flex items-center gap-1">
                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: CONF_COLORS[d.name] }} />
                {d.value} {d.name}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={PANEL}>
          <h3 className="text-sm font-semibold">Recurring themes</h3>
          <p className="text-xs text-white/55">Most frequent words in public records</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {stats.topThemes.map((t, i) => (
              <li
                key={t.word}
                className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-white/90"
                style={{ fontSize: `${Math.max(11, 17 - i)}px` }}
              >
                {t.word} <span className="text-white/50">{t.count}</span>
              </li>
            ))}
          </ul>
        </div>
        <Timeline analysis={analysis} />
      </div>
    </div>
  );
}

function Timeline({ analysis }: { analysis: Analysis }) {
  const timeline = analysis.turningPoints.filter((t) => t.date).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  return (
    <div className={PANEL}>
      <h3 className="text-sm font-semibold">Turning-point timeline</h3>
      <ol className="mt-3 space-y-3 border-l border-white/20 pl-4">
        {timeline.length === 0 && <li className="text-sm text-white/55">No dated turning points found.</li>}
        {timeline.map((t) => (
          <li key={`${t.date}-${t.title}`} className="relative text-sm">
            <span
              aria-hidden="true"
              className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#ff9f0a] ring-4 ring-[#ff9f0a]/20"
            />
            <p className="text-xs text-white/55">{t.date}</p>
            <p className="font-medium">{t.title}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
