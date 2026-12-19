"use client";

import { useRef, useState } from "react";
import { CATEGORIES, CATEGORY_META, type Category } from "@/lib/categories";
import type { DashboardStats } from "@/lib/dashboard";
import type { Analysis, Entry } from "@/lib/types";
import CategoryPanel from "./dashboard/CategoryPanel";
import Overview from "./dashboard/Overview";

type TabId = "overview" | Category;

interface DashboardProps {
  stats: DashboardStats;
  analysis: Analysis;
  entries: Entry[];
  lookup: Map<string, Entry>;
}

const tabLabel = (id: TabId) => (id === "overview" ? "Overview" : CATEGORY_META[id].label);
const tabIcon = (id: TabId) => (id === "overview" ? "🗂️" : CATEGORY_META[id].icon);

/** Year dashboard: an Overview tab plus one accessible tab per life category that has data. */
export default function Dashboard({ stats, analysis, entries, lookup }: DashboardProps) {
  const categories = CATEGORIES.filter((c) => stats.categories.counts[c] > 0);
  const tabs: TabId[] = ["overview", ...categories];
  const [selected, setSelected] = useState<TabId>("overview");
  const active = tabs.includes(selected) ? selected : "overview";
  const tabRefs = useRef(new Map<TabId, HTMLButtonElement>());

  const select = (id: TabId, focus = false) => {
    setSelected(id);
    if (focus) tabRefs.current.get(id)?.focus();
  };

  // WAI-ARIA tabs pattern: arrows move between tabs, Home/End jump to the ends.
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = tabs.indexOf(active);
    const next: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
    if (!(e.key in next)) return;
    e.preventDefault();
    select(tabs[(next[e.key] + tabs.length) % tabs.length], true);
  };

  const openCategory = (c: Category) => {
    select(c);
    // Move focus after the tab is rendered as selected, so keyboard users land on it.
    requestAnimationFrame(() => tabRefs.current.get(c)?.focus());
  };

  return (
    <section aria-labelledby="h-dash" className="space-y-4">
      <h2 id="h-dash" className="text-lg font-semibold">
        Dashboard
      </h2>
      <div
        role="tablist"
        aria-label="Dashboard views"
        onKeyDown={onKeyDown}
        className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-black/25 p-1"
      >
        {tabs.map((id) => {
          const isActive = id === active;
          return (
            <button
              key={id}
              ref={(el) => {
                if (el) tabRefs.current.set(id, el);
                else tabRefs.current.delete(id);
              }}
              type="button"
              role="tab"
              id={`dash-tab-${id}`}
              aria-selected={isActive}
              aria-controls={`dash-panel-${id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => select(id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-[#0a84ff] ${
                isActive ? "bg-white/20 text-white shadow-sm" : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span aria-hidden="true">{tabIcon(id)} </span>
              {tabLabel(id)}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`dash-panel-${active}`} aria-labelledby={`dash-tab-${active}`} tabIndex={0}>
        {active === "overview" ? (
          <Overview stats={stats} analysis={analysis} entries={entries} categories={categories} onOpen={openCategory} />
        ) : (
          <CategoryPanel
            category={active}
            stats={stats.categories}
            entries={entries}
            note={analysis.categoryNotes?.find((n) => n.category === active)}
            lookup={lookup}
          />
        )}
      </div>
    </section>
  );
}
