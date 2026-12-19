"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { buildSlides } from "@/lib/wrapped";
import type { Insight } from "@/lib/types";
import Tour from "./onboarding/Tour";
import { markTourDone, shouldAutoOpenTour } from "./onboarding/tourSteps";
import AskStep from "./steps/AskStep";
import DataStep from "./steps/DataStep";
import InsightsStep from "./steps/InsightsStep";
import PlanStep from "./steps/PlanStep";
import StoryStep from "./steps/StoryStep";
import Dock from "./workspace/Dock";
import MenuBar from "./workspace/MenuBar";
import Sidebar from "./workspace/Sidebar";
import { STEPS, type Step } from "./workspace/constants";
import { TASK, useWorkspace } from "./workspace/useWorkspace";

// Wrapped opens only on click, so its code loads on demand instead of with the page.
const Wrapped = dynamic(() => import("./Wrapped"));

/**
 * The signed-in app: a macOS-style window around the five-step workflow
 * (data → insights → ask & challenge → plan → story). State lives in `useWorkspace`;
 * this component only handles navigation and layout.
 */
export default function Workspace({ user }: { user: string }) {
  const ws = useWorkspace();
  const { state, dispatch, busy } = ws;
  const { entries, analysis, chat, plan, story, lang, mode } = state;

  const [step, setStep] = useState<Step>("data");
  const [question, setQuestion] = useState("");
  const [showWrapped, setShowWrapped] = useState(false);
  // A reducer rather than useState: it is opened from a mount effect that reads localStorage.
  const [showTour, setShowTour] = useReducer((_: boolean, open: boolean) => open, false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // First visit: open the tour once. Reads localStorage after mount, so SSR and tests without storage never see it.
  useEffect(() => {
    let storage: Storage | null = null;
    try {
      storage = window.localStorage;
    } catch {
      storage = null;
    }
    if (shouldAutoOpenTour(storage)) setShowTour(true);
  }, []);

  const closeTour = useCallback(() => {
    setShowTour(false);
    try {
      markTourDone(window.localStorage);
    } catch {
      // Storage blocked: nothing to remember.
    }
  }, []);

  const lookup = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const privateCount = useMemo(() => entries.filter((e) => e.private).length, [entries]);
  const current = STEPS.find((s) => s.id === step) ?? STEPS[0];
  const isLocked = (s: Step) => s !== "data" && !analysis;

  // Locked steps are disabled in the navigation UI; `go` itself stays unconditional because callers
  // such as "analysis finished" run before the new analysis reaches this render's closure.
  function go(next: Step) {
    setStep(next);
    ws.setError("");
    // Move focus to the new step's heading so keyboard and screen-reader users land on the content.
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function challenge(insight: Insight) {
    setQuestion(`I disagree with "${insight.title}": `);
    go("ask");
  }

  async function ask(q: string) {
    setQuestion("");
    await ws.ask(q);
  }

  function reset() {
    ws.reset();
    setStep("data");
  }

  const closeWrapped = useCallback(() => setShowWrapped(false), []);

  async function signOut() {
    await fetch("/api/logout", { method: "POST" });
    window.location.reload();
  }

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden">
      <MenuBar
        stepLabel={current.label}
        lang={lang}
        onLangChange={(l) => dispatch({ type: "setLang", lang: l })}
        records={entries.length}
        privateRecords={privateCount}
        user={user}
        onSignOut={signOut}
        greeting={ws.profileName}
        onTutorial={() => setShowTour(true)}
      />

      <div className="px-2 pb-32 pt-11 md:px-8">
        <div className="window-in glass window-shadow mx-auto flex h-[calc(100dvh-10rem)] min-h-[380px] max-w-6xl flex-col overflow-hidden rounded-xl">
          <div className="relative flex h-11 shrink-0 items-center border-b border-white/10 bg-white/[0.04] px-4">
            <div className="traffic flex items-center gap-2">
              <button type="button" onClick={signOut} aria-label="Close window and sign out" className="tl tl-red">
                ×
              </button>
              <button type="button" onClick={() => go("data")} aria-label="Go to your data" className="tl tl-yellow">
                –
              </button>
              <button
                type="button"
                onClick={() => !isLocked("story") && go("story")}
                aria-label="Go to shareable story"
                className="tl tl-green"
              >
                +
              </button>
            </div>
            <p className="pointer-events-none absolute inset-x-0 text-center text-[13px] font-semibold text-white/85">
              {ws.profileName ? `Hey ${ws.profileName} 👋 · ` : `${current.icon} `}YearWise — {current.label}
            </p>
          </div>

          <div className="flex min-h-0 flex-1">
            <Sidebar
              step={step}
              isLocked={isLocked}
              onNavigate={go}
              records={entries.length}
              privateRecords={privateCount}
              analysed={Boolean(analysis)}
              mode={mode}
            />

            <div className="mac-scroll min-w-0 flex-1 overflow-y-auto p-5 md:p-7">
              <p role="status" aria-live="polite" className="sr-only">
                {ws.status}
              </p>
              {ws.error && (
                <div role="alert" className="mb-4 rounded-lg border border-rose-400/50 bg-rose-500/15 p-3 text-rose-100">
                  {ws.error}
                </div>
              )}

              <main id="main">
                {step === "data" && <DataStep ws={{ ...ws, reset }} headingRef={headingRef} onAnalysed={() => go("insights")} />}
                {step === "insights" && analysis && (
                  <InsightsStep
                    analysis={analysis}
                    entries={entries}
                    lookup={lookup}
                    dispatch={dispatch}
                    onChallenge={challenge}
                    onNavigate={go}
                    headingRef={headingRef}
                  />
                )}
                {step === "ask" && analysis && (
                  <AskStep
                    analysis={analysis}
                    chat={chat}
                    lookup={lookup}
                    lang={lang}
                    thinking={busy === TASK.ask}
                    disabled={busy !== null}
                    question={question}
                    onQuestionChange={setQuestion}
                    onAsk={ask}
                    onVoiceError={ws.setError}
                    onApplyRevision={ws.applyRevision}
                    onWithdraw={ws.withdrawInsight}
                    headingRef={headingRef}
                  />
                )}
                {step === "plan" && analysis && (
                  <PlanStep
                    plan={plan}
                    lookup={lookup}
                    planning={busy === TASK.plan}
                    disabled={busy !== null}
                    onMakePlan={ws.makePlan}
                    onNext={() => go("story")}
                    headingRef={headingRef}
                  />
                )}
                {step === "story" && analysis && (
                  <StoryStep
                    story={story}
                    excluded={state.excluded}
                    privateCount={privateCount}
                    wordList={ws.wordList}
                    writing={busy === TASK.story}
                    disabled={busy !== null}
                    onMakeStory={ws.makeStory}
                    onPlayWrapped={() => setShowWrapped(true)}
                    onStatus={ws.setStatus}
                    headingRef={headingRef}
                  />
                )}
              </main>
            </div>
          </div>
        </div>
      </div>

      {showWrapped && analysis && <Wrapped slides={buildSlides(entries, analysis, story, plan, ws.wordList)} onClose={closeWrapped} />}

      {showTour && <Tour name={ws.profileName} onClose={closeTour} />}

      <Dock step={step} isLocked={isLocked} onNavigate={go} />
    </div>
  );
}
