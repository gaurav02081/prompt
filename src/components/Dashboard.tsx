"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardStats } from "@/lib/dashboard";
import type { Analysis } from "@/lib/types";

const CONF_COLORS = { strong: "#30d158", moderate: "#0a84ff", thin: "#ffd60a" };
const SOURCE_COLORS = ["#0a84ff", "#bf5af2", "#ff9f0a", "#ff375f", "#30d158", "#64d2ff"];
const tooltipStyle = {
  background: "rgba(28,28,34,0.95)",
  border: "1px solid rgba(255,255,255,0.15)",
  borderRadius: 10,
  color: "#fff",
  fontSize: 12,
};

function Tile({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.06] p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-white/55">{label}</p>
      <p className={`mt-1 text-3xl font-semibold tabular-nums ${accent}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-white/55">{hint}</p>}
    </div>
  );
}

const fmtMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString([], { month: "short" });

export default function Dashboard({ stats, analysis }: { stats: DashboardStats; analysis: Analysis }) {
  const confData = (Object.keys(CONF_COLORS) as (keyof typeof CONF_COLORS)[])
    .map((k) => ({ name: k, value: stats.confidence[k] }))
    .filter((d) => d.value > 0);
  const timeline = analysis.turningPoints.filter((t) => t.date).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));

  return (
    <section aria-labelledby="h-dash" className="space-y-4">
      <h2 id="h-dash" className="text-lg font-semibold">
        Dashboard
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          label="Evidence records"
          value={String(stats.records)}
          hint={`${stats.sources.length} sources · ${stats.privateRecords} private`}
          accent="text-[#64b5ff]"
        />
        <Tile
          label="Average energy"
          value={stats.avgEnergy === null ? "—" : `${stats.avgEnergy > 0 ? "+" : ""}${stats.avgEnergy}`}
          hint={`${stats.monthsCovered} months covered`}
          accent={stats.avgEnergy !== null && stats.avgEnergy < 0 ? "text-[#ff6961]" : "text-[#30d158]"}
        />
        <Tile
          label="Best · worst month"
          value={
            stats.bestMonth ? `${fmtMonth(stats.bestMonth.month)} · ${stats.worstMonth ? fmtMonth(stats.worstMonth.month) : "—"}` : "—"
          }
          hint={
            stats.bestMonth
              ? `${stats.bestMonth.energy > 0 ? "+" : ""}${stats.bestMonth.energy} vs ${stats.worstMonth?.energy ?? ""}`
              : undefined
          }
          accent="text-[#ffd60a]"
        />
        <Tile
          label="Evidence coverage"
          value={`${stats.evidenceCoverage}%`}
          hint={`${stats.insights} insights cite your records`}
          accent="text-[#bf5af2]"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <figure className="rounded-xl border border-white/10 bg-white/[0.06] p-4 lg:col-span-2">
          <figcaption className="text-sm font-semibold">Energy vs activity by month</figcaption>
          <p className="text-xs text-white/55">Bars: records logged · line: energy (−5 draining to +5 energising)</p>
          <div
            className="mt-2 h-56"
            role="img"
            aria-label={`Energy by month: ${stats.activity.map((a) => `${a.month} ${a.energy ?? "no score"}`).join(", ")}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={stats.activity} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
                <XAxis dataKey="month" tickFormatter={fmtMonth} stroke="rgba(255,255,255,0.5)" fontSize={11} tickLine={false} />
                <YAxis yAxisId="r" stroke="rgba(255,255,255,0.3)" fontSize={11} allowDecimals={false} tickLine={false} />
                <YAxis yAxisId="e" orientation="right" domain={[-5, 5]} stroke="rgba(255,255,255,0.3)" fontSize={11} tickLine={false} />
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
            </ResponsiveContainer>
          </div>
        </figure>

        <figure className="rounded-xl border border-white/10 bg-white/[0.06] p-4">
          <figcaption className="text-sm font-semibold">How solid are the insights?</figcaption>
          <div className="h-40" role="img" aria-label={`Confidence: ${confData.map((d) => `${d.value} ${d.name}`).join(", ")}`}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={confData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={64} paddingAngle={3} stroke="none">
                  {confData.map((d) => (
                    <Cell key={d.name} fill={CONF_COLORS[d.name as keyof typeof CONF_COLORS]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="flex justify-center gap-3 text-xs text-white/75">
            {confData.map((d) => (
              <li key={d.name} className="flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ background: CONF_COLORS[d.name as keyof typeof CONF_COLORS] }}
                />
                {d.value} {d.name}
              </li>
            ))}
          </ul>
        </figure>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <figure className="rounded-xl border border-white/10 bg-white/[0.06] p-4">
          <figcaption className="text-sm font-semibold">Where the evidence comes from</figcaption>
          <div className="mt-2 h-40" role="img" aria-label={stats.sources.map((s) => `${s.name}: ${s.count}`).join(", ")}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.sources} layout="vertical" margin={{ left: 0, right: 12 }}>
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  stroke="rgba(255,255,255,0.6)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.05)" }} />
                <Bar dataKey="count" name="Records" radius={[0, 6, 6, 0]}>
                  {stats.sources.map((s, i) => (
                    <Cell key={s.name} fill={SOURCE_COLORS[i % SOURCE_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>

        <div className="rounded-xl border border-white/10 bg-white/[0.06] p-4">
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

        <div className="rounded-xl border border-white/10 bg-white/[0.06] p-4">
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
      </div>
    </section>
  );
}
