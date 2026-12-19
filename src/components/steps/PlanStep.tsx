"use client";

import { useState } from "react";
import type { Entry, Plan } from "@/lib/types";
import { INPUT_CLASS } from "../workspace/constants";
import { BulletList, Button, Card, EvidenceList, StepHeading } from "../ui";

interface PlanStepProps {
  plan: Plan | null;
  lookup: Map<string, Entry>;
  planning: boolean;
  disabled: boolean;
  onMakePlan: (goals: string) => void;
  onNext: () => void;
  headingRef: React.Ref<HTMLHeadingElement>;
}

/** Step 4: a quarter-by-quarter plan where each action is tied to evidence. */
export default function PlanStep({ plan, lookup, planning, disabled, onMakePlan, onNext, headingRef }: PlanStepProps) {
  const [goals, setGoals] = useState("");
  return (
    <section aria-labelledby="h-plan" className="space-y-4">
      <StepHeading id="h-plan" headingRef={headingRef}>
        A realistic plan for next year
      </StepHeading>
      <Card>
        <label htmlFor="goals" className="font-semibold">
          Anything you want next year to include? (optional)
        </label>
        <textarea
          id="goals"
          value={goals}
          onChange={(e) => setGoals(e.target.value)}
          rows={3}
          maxLength={1000}
          placeholder="Get promoted, run a half marathon, spend more time with family…"
          className={`mt-2 ${INPUT_CLASS} p-3`}
        />
        <Button className="mt-2" onClick={() => onMakePlan(goals)} disabled={disabled}>
          {planning ? "Planning…" : plan ? "Regenerate plan" : "Build my plan"}
        </Button>
      </Card>
      {plan && (
        <>
          <p className="text-lg font-semibold text-[#ffd60a]">{plan.intention}</p>
          <div className="grid gap-4 md:grid-cols-2">
            {plan.quarters.map((q) => (
              <Card key={q.quarter}>
                <h2 className="font-semibold">
                  {q.quarter}: {q.focus}
                </h2>
                <ul className="mt-2 space-y-3">
                  {q.actions.map((a) => (
                    <li key={a.action} className="text-sm">
                      <p className="font-medium">{a.action}</p>
                      <p className="text-white/60">{a.why}</p>
                      <EvidenceList ids={a.evidence} lookup={lookup} />
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h2 className="font-semibold">Stop doing</h2>
              <BulletList items={plan.stopDoing} />
            </Card>
            <Card>
              <h2 className="font-semibold">How this plan could fail</h2>
              <BulletList items={plan.risks} />
            </Card>
          </div>
          <Button onClick={onNext}>Create my shareable story →</Button>
        </>
      )}
    </section>
  );
}
