"use client";

import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { CATEGORY_META, type Category } from "@/lib/categories";
import type { CategoryStats } from "@/lib/dashboard";
import type { CategoryNote, Entry } from "@/lib/types";
import FinanceCharts from "./FinanceCharts";
import ScreenTimeCharts from "./ScreenTimeCharts";
import {
  AXIS,
  CategoryNoteCard,
  ChartFigure,
  GRID,
  MonthlyBars,
  PALETTE,
  PANEL,
  ThinEvidence,
  Tile,
  fmtHours,
  fmtMonth,
  fmtMonthLong,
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
      return <FinanceCharts f={stats.finance} />;
    case "screenTime":
      return <ScreenTimeCharts s={stats.screenTime} />;
    case "calendar":
      return (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Tile label="Events" value={String(stats.calendar.events)} accent="text-[#64b5ff]" />
            <Tile label="Time scheduled" value={fmtHours(stats.calendar.totalMinutes)} accent="text-[#bf5af2]" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <MonthlyBars title="Events per month" data={stats.calendar.byMonth} dataKey="events" name="Events" color={PALETTE[0]} />
            <Weekdays days={stats.calendar.byWeekday} />
          </div>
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

/** Events per weekday, Monday first, from events that have a date. */
function Weekdays({ days }: { days: CategoryStats["calendar"]["byWeekday"] }) {
  if (days.every((d) => d.events === 0)) return <p className={`${PANEL} text-sm text-white/60`}>Busiest weekdays: no dated events.</p>;
  const busiest = [...days].sort((a, b) => b.events - a.events)[0];
  return (
    <ChartFigure
      title="Busiest weekdays"
      hint={`Most events land on ${busiest.day}`}
      summary={`Events by weekday: ${days.map((d) => `${d.day} ${d.events}`).join(", ")}`}
    >
      <BarChart data={days} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="day" {...AXIS} />
        <YAxis {...AXIS} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.05)" }} />
        <Bar dataKey="events" name="Events" fill={PALETTE[2]} radius={[4, 4, 0, 0]} barSize={22} />
      </BarChart>
    </ChartFigure>
  );
}
