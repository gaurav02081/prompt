import { buildEntries } from "./parse";
import { isPrivateByDefault } from "./privacy";
import type { Analysis, ChatMessage, ChatReply, Entry, Insight, InsightKind, Language, Mode, Plan, SourceDoc, Story } from "./types";

export type { SourceDoc } from "./types";

/**
 * Pure state model for the YearWise workspace. Every change goes through `workspaceReducer`,
 * so the rules (for example "editing an insight invalidates the plan and story") live in one
 * place and are unit-tested without rendering React.
 */

export type ChatTurn = ChatMessage & { reply?: ChatReply; applied?: boolean };

export interface WorkspaceState {
  mode: Mode;
  lang: Language;
  privateWords: string;
  docs: SourceDoc[];
  entries: Entry[];
  analysis: Analysis | null;
  chat: ChatTurn[];
  plan: Plan | null;
  story: Story | null;
  excluded: number;
  /** True once saved state has been restored from localStorage (never persisted). */
  hydrated: boolean;
}

export const INITIAL_STATE: WorkspaceState = {
  mode: "personal",
  lang: "en",
  privateWords: "",
  docs: [],
  entries: [],
  analysis: null,
  chat: [],
  plan: null,
  story: null,
  excluded: 0,
  hydrated: false,
};

export type WorkspaceAction =
  | { type: "hydrate"; saved: Partial<WorkspaceState> }
  | { type: "setSources"; docs: SourceDoc[]; entries: Entry[] }
  | { type: "setMode"; mode: Mode }
  | { type: "setLang"; lang: Language }
  | { type: "setPrivateWords"; value: string }
  | { type: "togglePrivate"; id: string }
  | { type: "toggleSourcePrivate"; source: string }
  | { type: "analysisReady"; analysis: Analysis }
  | { type: "chatAdd"; turn: ChatTurn }
  | { type: "updateInsight"; kind: InsightKind; index: number; insight: Insight }
  | { type: "applyRevision"; turnIndex: number }
  | { type: "withdrawInsight"; turnIndex: number }
  | { type: "planReady"; plan: Plan }
  | { type: "storyReady"; story: Story; excluded: number }
  | { type: "reset" };

/** Anything derived from the analysis is stale once the analysis changes. */
const invalidateDerived = (s: WorkspaceState): WorkspaceState => ({ ...s, plan: null, story: null });

/** Replaces the insight at `index`, or appends it when the index is out of range. */
export function replaceInsight(analysis: Analysis, kind: InsightKind, index: number, insight: Insight): Analysis {
  const list = [...analysis[kind]];
  if (index >= 0 && index < list.length) list[index] = insight;
  else list.push(insight);
  return { ...analysis, [kind]: list };
}

export function removeInsight(analysis: Analysis, kind: InsightKind, index: number): Analysis {
  return { ...analysis, [kind]: analysis[kind].filter((_, i) => i !== index) };
}

/** Makes every record in `source` private, or public again if all of them already are. */
export function toggleSourcePrivacy(entries: Entry[], source: string): Entry[] {
  const allPrivate = entries.filter((e) => e.source === source).every((e) => e.private);
  return entries.map((e) => (e.source === source ? { ...e, private: !allPrivate } : e));
}

const markTurnApplied = (chat: ChatTurn[], turnIndex: number): ChatTurn[] =>
  chat.map((t, i) => (i === turnIndex ? { ...t, applied: true } : t));

export function workspaceReducer(state: WorkspaceState, action: WorkspaceAction): WorkspaceState {
  switch (action.type) {
    case "hydrate":
      return { ...state, ...action.saved, hydrated: true };
    case "setSources":
      return { ...state, docs: action.docs, entries: action.entries, analysis: null, plan: null, story: null, chat: [] };
    case "setMode":
      return { ...state, mode: action.mode };
    case "setLang":
      return { ...state, lang: action.lang };
    case "setPrivateWords":
      return { ...state, privateWords: action.value, story: null };
    case "togglePrivate":
      return { ...state, story: null, entries: state.entries.map((e) => (e.id === action.id ? { ...e, private: !e.private } : e)) };
    case "toggleSourcePrivate":
      return { ...state, story: null, entries: toggleSourcePrivacy(state.entries, action.source) };
    case "analysisReady":
      return invalidateDerived({ ...state, analysis: action.analysis });
    case "chatAdd":
      return { ...state, chat: [...state.chat, action.turn] };
    case "updateInsight":
      if (!state.analysis) return state;
      return invalidateDerived({ ...state, analysis: replaceInsight(state.analysis, action.kind, action.index, action.insight) });
    case "applyRevision": {
      const rev = state.chat[action.turnIndex]?.reply?.revision;
      if (!rev || !state.analysis) return state;
      return invalidateDerived({
        ...state,
        analysis: replaceInsight(state.analysis, rev.kind, rev.index, rev.insight),
        chat: markTurnApplied(state.chat, action.turnIndex),
      });
    }
    case "withdrawInsight": {
      const target = state.chat[action.turnIndex]?.reply?.withdraw;
      if (!target || !state.analysis) return state;
      return invalidateDerived({
        ...state,
        analysis: removeInsight(state.analysis, target.kind, target.index),
        chat: markTurnApplied(state.chat, action.turnIndex),
      });
    }
    case "planReady":
      return { ...state, plan: action.plan };
    case "storyReady":
      return { ...state, story: action.story, excluded: action.excluded };
    case "reset":
      return { ...INITIAL_STATE, mode: state.mode, lang: state.lang, hydrated: state.hydrated };
  }
}

/**
 * The user's explicit privacy choices, read back from the current records:
 * `privateIds` = marked private; `publicIds` = default-private records (AI chats, photos) the
 * user deliberately made public. Both survive a rebuild of the entries.
 */
export function privacyOverrides(entries: Entry[]): { privateIds: Set<string>; publicIds: Set<string> } {
  const privateIds = new Set<string>();
  const publicIds = new Set<string>();
  for (const e of entries) {
    if (e.private) privateIds.add(e.id);
    else if (isPrivateByDefault(e.category)) publicIds.add(e.id);
  }
  return { privateIds, publicIds };
}

/** Re-parses `docs`, keeping every privacy choice the user made on `previous` (and default-private categories). */
export function rebuildEntries(docs: SourceDoc[], previous: Entry[]): Entry[] {
  const { privateIds, publicIds } = privacyOverrides(previous);
  return buildEntries(docs, privateIds, publicIds);
}

/** Parses the comma-separated private-words field into the list sent to the server. */
export function parseWordList(value: string): string[] {
  return value
    .split(",")
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);
}

/** Marks entries private when they contain any of `matches` (case-insensitive). */
export function markPrivateMatches(entries: Entry[], matches: string[]): Entry[] {
  if (matches.length === 0) return entries;
  const needles = matches.map((m) => m.toLowerCase());
  return entries.map((e) => (needles.some((m) => e.text.toLowerCase().includes(m)) ? { ...e, private: true } : e));
}

export function filterEntries(entries: Entry[], query: string): Entry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((e) => `${e.id} ${e.text} ${e.source}`.toLowerCase().includes(q));
}

/** The fields persisted to localStorage (data never leaves the browser except for AI calls). */
export function persistable(state: WorkspaceState): Partial<WorkspaceState> {
  const { mode, lang, privateWords, docs, entries, analysis, chat, plan, story, excluded } = state;
  return { mode, lang, privateWords, docs, entries, analysis, chat, plan, story, excluded };
}

/** Reads saved state defensively: corrupt or foreign data yields an empty object. */
export function readSavedState(raw: string | null): Partial<WorkspaceState> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    const saved = parsed as Partial<WorkspaceState>;
    return {
      ...saved,
      docs: Array.isArray(saved.docs) ? saved.docs : [],
      entries: Array.isArray(saved.entries) ? saved.entries : [],
      chat: Array.isArray(saved.chat) ? saved.chat : [],
    };
  } catch {
    return {};
  }
}
