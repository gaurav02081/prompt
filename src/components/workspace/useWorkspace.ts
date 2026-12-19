"use client";

import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { postJson } from "@/lib/client";
import { cleanProfile, loadProfile, parseProfileName, saveProfile } from "@/lib/profile";
import type { Analysis, ChatReply, Plan, Story } from "@/lib/types";
import {
  INITIAL_STATE,
  markPrivateMatches,
  parseWordList,
  persistable,
  readSavedState,
  rebuildEntries,
  workspaceReducer,
  type SourceDoc,
} from "@/lib/workspace";
import { SAVE_DEBOUNCE_MS, STORAGE_KEY } from "./constants";

/** Labels for long-running AI calls; also used to show per-button progress text. */
export const TASK = {
  analyze: "Analysing your year",
  ask: "Thinking",
  plan: "Building your plan",
  story: "Writing your story",
} as const;
export type Task = (typeof TASK)[keyof typeof TASK];

/**
 * Owns all workspace state: the reducer, localStorage persistence, and the AI calls with their
 * busy / error / screen-reader status. Components receive data and intent-named callbacks only.
 */
export function useWorkspace() {
  const [state, dispatch] = useReducer(workspaceReducer, INITIAL_STATE);
  const [busy, setBusy] = useState<Task | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  // The me.md profile has its own storage key, so "Clear everything" keeps it.
  const [profile, setProfileState] = useReducer((_: string, next: string) => next, "");

  // Data stays in this browser only; restore after mount because localStorage is unavailable during SSR.
  useEffect(() => {
    dispatch({ type: "hydrate", saved: readSavedState(localStorage.getItem(STORAGE_KEY)) });
    setProfileState(loadProfile());
  }, []);

  const setProfile = useCallback((value: string) => {
    setProfileState(value);
    saveProfile(value);
  }, []);
  const profileName = useMemo(() => parseProfileName(profile), [profile]);

  useEffect(() => {
    // Save only after restoring, so the initial empty state never overwrites saved data.
    // Debounced: typing in a field does not serialize the whole year on every keystroke.
    if (!state.hydrated) return;
    const timer = setTimeout(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable(state))), SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const wordList = useMemo(() => parseWordList(state.privateWords), [state.privateWords]);

  const run = useCallback(async <T>(task: Task, fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(task);
    setError("");
    setStatus(`${task}…`);
    try {
      const result = await fn();
      setStatus(`${task} done.`);
      return result;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Something went wrong";
      setError(message);
      setStatus(`Error: ${message}`);
      return undefined;
    } finally {
      setBusy(null);
    }
  }, []);

  /** Re-parses all sources into evidence records, keeping records the user already marked private. */
  const setSources = useCallback(
    (docs: SourceDoc[], privateMatches: string[] = []) => {
      const entries = markPrivateMatches(rebuildEntries(docs, state.entries), privateMatches);
      dispatch({ type: "setSources", docs, entries });
      setStatus(`${entries.length} records ready.`);
    },
    [state.entries],
  );

  const { entries, analysis, mode, lang, chat } = state;
  const cleanedProfile = cleanProfile(profile);
  // Sent only when present; the API treats `profile` as optional context about the user.
  const common = { entries, mode, lang, ...(cleanedProfile ? { profile: cleanedProfile } : {}) };

  const analyze = async (): Promise<boolean> => {
    const res = await run(TASK.analyze, () => postJson<{ analysis: Analysis }>("/api/analyze", common));
    if (res) dispatch({ type: "analysisReady", analysis: res.analysis });
    return Boolean(res);
  };

  const ask = async (question: string) => {
    if (!analysis || !question.trim()) return;
    const history = chat.map(({ role, text }) => ({ role, text }));
    dispatch({ type: "chatAdd", turn: { role: "user", text: question } });
    const res = await run(TASK.ask, () => postJson<{ reply: ChatReply }>("/api/chat", { ...common, analysis, history, question }));
    if (res) dispatch({ type: "chatAdd", turn: { role: "assistant", text: res.reply.answer, reply: res.reply } });
  };

  const makePlan = async (goals: string) => {
    const res = await run(TASK.plan, () => postJson<{ plan: Plan }>("/api/plan", { ...common, analysis, goals }));
    if (res) dispatch({ type: "planReady", plan: res.plan });
  };

  const makeStory = async (tone: string) => {
    const res = await run(TASK.story, () =>
      postJson<{ story: Story; excluded: number }>("/api/story", { ...common, analysis, tone, privateWords: wordList }),
    );
    if (res) dispatch({ type: "storyReady", story: res.story, excluded: res.excluded });
  };

  const applyRevision = (turnIndex: number) => {
    const revision = chat[turnIndex]?.reply?.revision;
    if (!revision) return;
    dispatch({ type: "applyRevision", turnIndex });
    setStatus(`Updated "${revision.insight.title}" in your insights.`);
  };

  const withdrawInsight = (turnIndex: number) => {
    const target = chat[turnIndex]?.reply?.withdraw;
    if (!target || !analysis) return;
    const removed = analysis[target.kind][target.index];
    dispatch({ type: "withdrawInsight", turnIndex });
    setStatus(removed ? `Withdrew "${removed.title}".` : "Insight withdrawn.");
  };

  const reset = () => {
    localStorage.removeItem(STORAGE_KEY);
    dispatch({ type: "reset" });
  };

  return {
    state,
    dispatch,
    busy,
    error,
    status,
    setError,
    setStatus,
    profile,
    profileName,
    setProfile,
    wordList,
    setSources,
    analyze,
    ask,
    makePlan,
    makeStory,
    applyRevision,
    withdrawInsight,
    reset,
  };
}

export type WorkspaceApi = ReturnType<typeof useWorkspace>;
