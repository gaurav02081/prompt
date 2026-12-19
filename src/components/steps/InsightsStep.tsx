"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { computeStats } from "@/lib/dashboard";
import type { Analysis, Entry, Insight, InsightKind } from "@/lib/types";
import type { WorkspaceAction } from "@/lib/workspace";
import { INSIGHT_KINDS, KIND_LABEL, type Step } from "../workspace/constants";
import { BulletList, Button, Card, ConfidenceBadge, EvidenceList, StepHeading } from "../ui";

interface InsightsStepProps {
  analysis: Analysis;
  entries: Entry[];
  lookup: Map<string, Entry>;
  dispatch: (action: WorkspaceAction) => void;
  onChallenge: (insight: Insight) => void;
  onNavigate: (step: Step) => void;
  headingRef: React.Ref<HTMLHeadingElement>;
}

// Recharts is the largest client dependency; load it only once an analysis exists.
const Dashboard = dynamic(() => import("../Dashboard"), {
  loading: () => (
    <p role="status" className="text-sm text-white/60">
      Loading dashboard…
    </p>
  ),
});

const formatEnergy = (energy: number) => (energy > 0 ? `+${energy}` : String(energy));

/** Step 2: the dashboard plus every pattern, turning point and blind spot with its evidence. */
export default function InsightsStep({ analysis, entries, lookup, dispatch, onChallenge, onNavigate, headingRef }: InsightsStepProps) {
  const stats = useMemo(() => computeStats(entries, analysis), [entries, analysis]);

  const toggleHidden = (kind: InsightKind, index: number, insight: Insight) =>
    dispatch({ type: "updateInsight", kind, index, insight: { ...insight, private: !insight.private } });

  return (
    <section aria-labelledby="h-ins" className="space-y-5">
      <StepHeading id="h-ins" headingRef={headingRef}>
        {analysis.headline}
      </StepHeading>
      <p className="max-w-3xl text-white/80">{analysis.summary}</p>

      <Dashboard stats={stats} analysis={analysis} entries={entries} lookup={lookup} />

      {analysis.months.length > 0 && (
        <details className="rounded-xl border border-white/10 bg-white/[0.06] p-4">
          <summary className="cursor-pointer font-semibold">Month-by-month notes with evidence</summary>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {analysis.months.map((m) => (
              <li key={m.month} className="rounded-lg bg-black/25 p-3 text-sm">
                <strong>{m.month}</strong> · energy {formatEnergy(m.energy)} — {m.note}
                <EvidenceList ids={m.evidence} lookup={lookup} />
              </li>
            ))}
          </ul>
        </details>
      )}

      {INSIGHT_KINDS.map((kind) => (
        <div key={kind}>
          <h2 className="mb-3 text-lg font-semibold">{KIND_LABEL[kind]}</h2>
          {analysis[kind].length === 0 && (
            <p className="text-sm text-white/60">Not enough evidence to name any {KIND_LABEL[kind].toLowerCase()}.</p>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {analysis[kind].map((insight, i) => (
              <InsightCard
                key={`${kind}-${i}`}
                insight={insight}
                lookup={lookup}
                onChallenge={() => onChallenge(insight)}
                onToggleHidden={() => toggleHidden(kind, i, insight)}
              />
            ))}
          </div>
        </div>
      ))}

      {analysis.dataGaps.length > 0 && (
        <Card>
          <h2 className="font-semibold">What this review can&apos;t see</h2>
          <BulletList items={analysis.dataGaps} className="text-white/80" />
        </Card>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => onNavigate("ask")}>Ask about my year →</Button>
        <Button variant="ghost" onClick={() => onNavigate("plan")}>
          Plan next year
        </Button>
      </div>
    </section>
  );
}

interface InsightCardProps {
  insight: Insight;
  lookup: Map<string, Entry>;
  onChallenge: () => void;
  onToggleHidden: () => void;
}

function InsightCard({ insight, lookup, onChallenge, onToggleHidden }: InsightCardProps) {
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold">
          {insight.title}
          {insight.date && <span className="ml-2 text-sm text-white/60">{insight.date}</span>}
        </h3>
        <ConfidenceBadge value={insight.confidence} />
      </div>
      <p className="mt-2 text-sm text-white/80">{insight.detail}</p>
      {insight.caveat && <p className="mt-2 text-sm text-[#ffd60a]">⚠ {insight.caveat}</p>}
      <EvidenceList ids={insight.evidence} lookup={lookup} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="ghost" onClick={onChallenge}>
          Challenge this
        </Button>
        <Button variant="ghost" aria-pressed={Boolean(insight.private)} onClick={onToggleHidden}>
          {insight.private ? "Hidden from story" : "Hide from story"}
        </Button>
      </div>
    </Card>
  );
}
