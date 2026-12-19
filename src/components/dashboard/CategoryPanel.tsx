"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import { CATEGORY_META, type Category } from "@/lib/categories";
import type { CategoryStats } from "@/lib/dashboard";
import type { CategoryNote, Entry } from "@/lib/types";
import {
  AXIS,
  CategoryNoteCard,
  ChartFigure,
  GRID,
  MonthlyBars,
  PANEL,
  ThinEvidence,
  Tile,
  fmtHours,
  fmtMonth,
  fmtMonthLong,
  fmtRupees,
  tooltipStyle,
} from "./shared";

interface CategoryPanelProps {
  category: Category;
  stats: CategoryStats;
  entries: Entry[];
  note?: CategoryNote;
  lookup: Map<string, Entry>;
}

/** One category tab: its analysis note, an honesty warning when data is thin, then its numbers. */
export default function CategoryPanel({ category, stats, entries, note, lookup }: CategoryPanelProps) {
  const meta = CATEGORY_META[category];
  return (
    <div className="space-y-4">
      <ThinEvidence count={stats.counts[category]} label={meta.label} />
      {note ? (
        <CategoryNoteCard note={note} lookup={lookup} />
      ) : (
        <p className="text-sm text-white/60">The analysis made no specific claim about {meta.label.toLowerCase()}.</p>
      )}
      <CategoryBody category={category} stats={stats} entries={entries} />
    </div>
  );
}

function CategoryBody({ category, stats, entries }: { category: Category; stats: CategoryStats; entries: Entry[] }) {
  switch (category) {
    case "finance":
      return <Finance f={stats.finance} />;
    case "screenTime":
      return <ScreenTime s={stats.screenTime} />;
    case "calendar":
      return (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Tile label="Events" value={String(stats.calendar.events)} accent="text-[#64b5ff]" />
            <Tile label="Time scheduled" value={fmtHours(stats.calendar.totalMinutes)} accent="text-[#bf5af2]" />
          </div>
          <MonthlyBars title="Events per month" data={stats.calendar.byMonth} dataKey="events" name="Events" color="#64b5ff" />
        </>
      );
    case "photos":
      return <Photos p={stats.photos} />;
    case "aiChats":
      return <AiChats a={stats.aiChats} />;
    default:
      return <Records category={category} entries={entries} count={stats.counts[category]} />;
  }
}

function Finance({ f }: { f: CategoryStats["finance"] }) {
  const net = f.received - f.spent;
  const top = f.topMerchants[0];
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
        <ChartFigure
          title="Spent vs received by month"
          summary={`Monthly money: ${f.byMonth.map((m) => `${fmtMonth(m.month)} spent ${fmtRupees(m.spent)}, received ${fmtRupees(m.received)}`).join("; ")}`}
        >
          <BarChart data={f.byMonth} margin={{ top: 8, right: 8, bottom: 0, left: 4 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} />
            <YAxis {...AXIS} tickFormatter={(v: number) => `₹${(v / 1000).toLocaleString("en-IN")}k`} />
            <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => fmtMonth(String(l))} formatter={(v) => fmtRupees(Number(v))} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="spent" name="Spent" fill="#ff6961" radius={[4, 4, 0, 0]} />
            <Bar dataKey="received" name="Received" fill="#30d158" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartFigure>
        <RankList
          title="Top merchants by spend"
          rows={f.topMerchants.map((m) => ({ label: m.label, value: m.spent, text: `${fmtRupees(m.spent)} · ${m.count}×` }))}
          color="#ff9f0a"
        />
      </div>
    </>
  );
}

function ScreenTime({ s }: { s: CategoryStats["screenTime"] }) {
  const avg = s.byMonth.length ? s.totalMinutes / s.byMonth.length : 0;
  const data = s.byMonth.map((m) => ({ month: m.month, hours: Math.round((m.minutes / 60) * 10) / 10 }));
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
      <div className="grid gap-4 lg:grid-cols-2">
        <RankList
          title="Top apps by time"
          rows={s.topApps.map((a) => ({ label: a.label, value: a.minutes, text: fmtHours(a.minutes) }))}
          color="#64b5ff"
        />
        {data.length > 0 ? (
          <ChartFigure
            title="Screen time by month"
            summary={`Hours per month: ${data.map((d) => `${fmtMonth(d.month)} ${d.hours} h`).join(", ")}`}
          >
            <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="month" tickFormatter={fmtMonth} {...AXIS} />
              <YAxis {...AXIS} />
              <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => fmtMonth(String(l))} formatter={(v) => `${v} h`} />
              <Area dataKey="hours" name="Hours" type="monotone" stroke="#bf5af2" fill="rgba(191,90,242,0.3)" strokeWidth={2} />
            </AreaChart>
          </ChartFigure>
        ) : (
          <p className={`${PANEL} text-sm text-white/60`}>No dated screen-time records to chart.</p>
        )}
      </div>
    </>
  );
}

function Photos({ p }: { p: CategoryStats["photos"] }) {
  const busiest = [...p.byMonth].sort((a, b) => b.count - a.count)[0];
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Tile label="Photos" value={String(p.count)} accent="text-[#ff9f0a]" />
        <Tile
          label="Busiest month"
          value={busiest ? fmtMonth(busiest.month) : "—"}
          hint={busiest ? `${busiest.count} photos` : undefined}
          accent="text-[#ffd60a]"
        />
      </div>
      {busiest && (
        <p className="text-sm text-white/75">
          You captured the most memories in {fmtMonthLong(busiest.month)} ({busiest.count} photos). Photo counts show when you took
          pictures, not how a month felt.
        </p>
      )}
      <MonthlyBars title="Photos per month" data={p.byMonth} dataKey="count" name="Photos" color="#ff9f0a" />
    </>
  );
}

function AiChats({ a }: { a: CategoryStats["aiChats"] }) {
  return (
    <>
      <Tile label="AI conversations" value={String(a.count)} accent="text-[#64d2ff]" />
      <div className="grid gap-4 lg:grid-cols-2">
        <MonthlyBars title="Chats per month" data={a.byMonth} dataKey="count" name="Chats" color="#64d2ff" />
        <div className={PANEL}>
          <h4 className="text-sm font-semibold">What you asked AI about</h4>
          <p className="text-xs text-white/55">Most frequent words in public chats</p>
          {a.topTopics.length === 0 ? (
            <p className="mt-3 text-sm text-white/60">No public chat text to read topics from.</p>
          ) : (
            <ul className="mt-3 flex flex-wrap gap-2">
              {a.topTopics.map((t) => (
                <li key={t.word} className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-sm text-white/90">
                  {t.word} <span className="text-white/50">{t.count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

function Records({ category, entries, count }: { category: Category; entries: Entry[]; count: number }) {
  const months = new Map<string, number>();
  for (const e of entries)
    if ((e.category ?? "journal") === category && e.date) months.set(e.date.slice(0, 7), (months.get(e.date.slice(0, 7)) ?? 0) + 1);
  const data = [...months].map(([month, records]) => ({ month, records })).sort((x, y) => x.month.localeCompare(y.month));
  return (
    <>
      <Tile label="Records" value={String(count)} accent="text-[#64b5ff]" />
      <MonthlyBars title="Records per month" data={data} dataKey="records" name="Records" color="#30d158" />
    </>
  );
}

/** Ranked horizontal bars as a real list, so the values are readable without the chart. */
function RankList({ title, rows, color }: { title: string; rows: { label: string; value: number; text: string }[]; color: string }) {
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
