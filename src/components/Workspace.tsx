"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildEntries } from "@/lib/parse";
import { SAMPLE_DOCS, SAMPLE_PRIVATE_MATCHES } from "@/lib/sample";
import type { Analysis, ChatMessage, ChatReply, Entry, Insight, InsightKind, Language, Mode, Plan, Story } from "@/lib/types";
import { computeStats } from "@/lib/dashboard";
import Dashboard from "./Dashboard";
import VoiceButton from "./VoiceButton";
import Wrapped, { buildSlides } from "./Wrapped";
import { Button, Card, ConfidenceBadge, EvidenceList } from "./ui";
import { useClock } from "./useClock";

type Step = "data" | "insights" | "ask" | "plan" | "story";
type Doc = { name: string; content: string };
type Turn = ChatMessage & { reply?: ChatReply; applied?: boolean };

const STEPS: { id: Step; label: string; icon: string; tint: string }[] = [
  { id: "data", label: "Your data", icon: "📂", tint: "from-sky-400 to-blue-600" },
  { id: "insights", label: "Insights", icon: "📊", tint: "from-fuchsia-400 to-purple-600" },
  { id: "ask", label: "Ask & challenge", icon: "💬", tint: "from-emerald-400 to-green-600" },
  { id: "plan", label: "Next-year plan", icon: "🗓️", tint: "from-orange-300 to-red-500" },
  { id: "story", label: "Shareable story", icon: "📰", tint: "from-pink-400 to-rose-600" },
];

const KIND_LABEL: Record<InsightKind, string> = { patterns: "Patterns", turningPoints: "Turning points", blindSpots: "Blind spots" };
const SUGGESTED = [
  "Which months drained me most, and why?",
  "What gave me the most energy this year?",
  "What did I keep starting and dropping?",
  "Where did my money go when I was stressed?",
];
const STORAGE_KEY = "yearwise-state-v1";
const MAX_FILE_BYTES = 500_000;

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401) window.location.reload();
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

export default function Workspace({ user }: { user: string }) {
  const [step, setStep] = useState<Step>("data");
  const [mode, setMode] = useState<Mode>("personal");
  const [docs, setDocs] = useState<Doc[]>([]);
  const [paste, setPaste] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [chat, setChat] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [goals, setGoals] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [tone, setTone] = useState("warm and reflective");
  const [story, setStory] = useState<Story | null>(null);
  const [lang, setLang] = useState<Language>("en");
  const [privateWords, setPrivateWords] = useState("");
  const [showWrapped, setShowWrapped] = useState(false);
  const [excluded, setExcluded] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [filter, setFilter] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const now = useClock();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const lookup = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const privateCount = entries.filter((e) => e.private).length;

  // Data stays in this browser only (localStorage); the server never stores it.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      if (saved) {
        // Restoring browser-only state after mount (localStorage is unavailable during SSR).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMode(saved.mode ?? "personal"); setLang(saved.lang ?? "en"); setPrivateWords(saved.privateWords ?? ""); setDocs(saved.docs ?? []); setEntries(saved.entries ?? []);
        setAnalysis(saved.analysis ?? null); setChat(saved.chat ?? []); setPlan(saved.plan ?? null); setStory(saved.story ?? null);
      }
    } catch { /* ignore corrupt state */ }
    setHydrated(true);
  }, []);

  useEffect(() => {
    // Only save after the saved state has been restored, so the first render never wipes it.
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, lang, privateWords, docs, entries, analysis, chat, plan, story }));
  }, [hydrated, mode, lang, privateWords, docs, entries, analysis, chat, plan, story]);

  function go(next: Step) {
    setStep(next);
    setError("");
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  async function run<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
    setBusy(label); setError(""); setStatus(`${label}…`);
    try {
      const result = await fn();
      setStatus(`${label} done.`);
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      setError(msg); setStatus(`Error: ${msg}`);
    } finally {
      setBusy(null);
    }
  }

  function rebuild(nextDocs: Doc[], privateMatches: string[] = []) {
    const keepPrivate = new Set(entries.filter((e) => e.private).map((e) => e.id));
    const built = buildEntries(nextDocs, keepPrivate).map((e) =>
      privateMatches.some((m) => e.text.toLowerCase().includes(m.toLowerCase())) ? { ...e, private: true } : e,
    );
    setDocs(nextDocs);
    setEntries(built);
    setAnalysis(null); setPlan(null); setStory(null); setChat([]);
    setStatus(`${built.length} records ready.`);
  }

  async function onFiles(files: FileList | null) {
    if (!files) return;
    const added: Doc[] = [];
    for (const f of Array.from(files)) {
      if (f.size > MAX_FILE_BYTES) { setError(`${f.name} is larger than 500 KB and was skipped.`); continue; }
      added.push({ name: f.name, content: await f.text() });
    }
    rebuild([...docs, ...added]);
  }

  function addPaste() {
    if (!paste.trim()) return;
    rebuild([...docs, { name: `notes-${docs.length + 1}.txt`, content: paste }]);
    setPaste("");
  }

  function togglePrivate(id: string) {
    setEntries((list) => list.map((e) => (e.id === id ? { ...e, private: !e.private } : e)));
    setStory(null);
  }

  async function analyze() {
    const res = await run("Analysing your year", () => post<{ analysis: Analysis }>("/api/analyze", { entries, mode, lang }));
    if (res) { setAnalysis(res.analysis); setPlan(null); setStory(null); go("insights"); }
  }

  async function ask(q: string) {
    if (!analysis || !q.trim()) return;
    const history = chat.map(({ role, text }) => ({ role, text }));
    setChat((c) => [...c, { role: "user", text: q }]);
    setQuestion("");
    const res = await run("Thinking", () => post<{ reply: ChatReply }>("/api/chat", { entries, analysis, history, question: q, mode, lang }));
    if (res) setChat((c) => [...c, { role: "assistant", text: res.reply.answer, reply: res.reply }]);
  }

  function updateInsight(kind: InsightKind, index: number, insight: Insight) {
    setAnalysis((a) => {
      if (!a) return a;
      const list = [...a[kind]];
      if (index >= 0 && index < list.length) list[index] = insight; else list.push(insight);
      return { ...a, [kind]: list };
    });
    setPlan(null); setStory(null);
  }

  function applyRevision(turnIndex: number) {
    const rev = chat[turnIndex]?.reply?.revision;
    if (!rev) return;
    updateInsight(rev.kind, rev.index, rev.insight);
    setChat((c) => c.map((t, i) => (i === turnIndex ? { ...t, applied: true } : t)));
    setStatus(`Updated "${rev.insight.title}" in your insights.`);
  }

  function challenge(insight: Insight) {
    setQuestion(`I disagree with "${insight.title}": `);
    go("ask");
  }

  async function makePlan() {
    const res = await run("Building your plan", () => post<{ plan: Plan }>("/api/plan", { entries, analysis, goals, mode, lang }));
    if (res) setPlan(res.plan);
  }

  async function makeStory() {
    const res = await run("Writing your story", () => post<{ story: Story; excluded: number }>("/api/story", { entries, analysis, tone, mode, lang, privateWords: wordList }));
    if (res) { setStory(res.story); setExcluded(res.excluded); }
  }

  function withdrawInsight(turnIndex: number) {
    const w = chat[turnIndex]?.reply?.withdraw;
    if (!w || !analysis) return;
    const removed = analysis[w.kind][w.index];
    setAnalysis({ ...analysis, [w.kind]: analysis[w.kind].filter((_, i) => i !== w.index) });
    setChat((c) => c.map((t, i) => (i === turnIndex ? { ...t, applied: true } : t)));
    setPlan(null); setStory(null);
    setStatus(removed ? `Withdrew "${removed.title}".` : "Insight withdrawn.");
  }

  function toggleSourcePrivate(source: string) {
    const all = entries.filter((e) => e.source === source).every((e) => e.private);
    setEntries((list) => list.map((e) => (e.source === source ? { ...e, private: !all } : e)));
    setStory(null);
  }

  function downloadStory() {
    if (!story) return;
    const md = [`# ${story.title}`, "", ...story.paragraphs.flatMap((p) => [p, ""]), "## Highlights", ...story.highlights.map((h) => `- ${h}`), "", "_Made with YearWise_"].join("\n");
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url; a.download = "my-year-in-review.md"; a.click();
    URL.revokeObjectURL(url);
    setStatus("Story downloaded.");
  }

  async function copyStory() {
    if (!story) return;
    await navigator.clipboard.writeText([story.title, "", ...story.paragraphs, "", ...story.highlights.map((h) => `• ${h}`)].join("\n"));
    setStatus("Story copied to clipboard.");
  }

  function reset() {
    localStorage.removeItem(STORAGE_KEY);
    setDocs([]); setEntries([]); setAnalysis(null); setChat([]); setPlan(null); setStory(null);
    go("data");
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.reload();
  }

  const shownEntries = filter ? entries.filter((e) => `${e.id} ${e.text} ${e.source}`.toLowerCase().includes(filter.toLowerCase())) : entries;
  const locked = (s: Step) => s !== "data" && !analysis;
  const wordList = privateWords.split(",").map((w) => w.trim()).filter((w) => w.length >= 2);
  const stats = useMemo(() => computeStats(entries, analysis), [entries, analysis]);

  const current = STEPS.find((s) => s.id === step)!;
  const clock = now ? now.toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden">
      {/* macOS-style menu bar */}
      <header className="glass-strong fixed inset-x-0 top-0 z-40 flex h-7 items-center justify-between border-x-0 border-t-0 px-4 text-[13px]">
        <div className="flex items-center gap-4">
          <span aria-hidden="true" className="text-base leading-none">🪞</span>
          <span className="font-bold">YearWise</span>
          <span className="hidden text-white/80 sm:inline">{current.label}</span>
          <span className="hidden text-white/60 md:inline">Powered by Gemini</span>
          <label htmlFor="lang" className="sr-only">AI output language</label>
          <select id="lang" value={lang} onChange={(e) => setLang(e.target.value as Language)} className="rounded bg-white/10 px-1.5 py-0.5 text-[12px] hover:bg-white/20">
            <option value="en">🌐 English</option>
            <option value="hi">🇮🇳 हिंदी</option>
            <option value="hinglish">💬 Hinglish</option>
          </select>
        </div>
        <div className="flex items-center gap-4 text-white/85">
          <span className="hidden sm:inline" title="Records loaded">📄 {entries.length}</span>
          <span className="hidden sm:inline" title="Private records">🔒 {privateCount}</span>
          <span className="hidden md:inline">{user}</span>
          <button type="button" onClick={logout} className="rounded px-1.5 hover:bg-white/15">Sign out</button>
          <span suppressHydrationWarning className="tabular-nums">{clock}</span>
        </div>
      </header>

      <div className="px-2 pb-32 pt-11 md:px-8">
        <div className="window-in glass window-shadow mx-auto flex h-[calc(100dvh-10rem)] min-h-[380px] max-w-6xl flex-col overflow-hidden rounded-xl">
          {/* Title bar with traffic lights */}
          <div className="relative flex h-11 shrink-0 items-center border-b border-white/10 bg-white/[0.04] px-4">
            <div className="traffic flex items-center gap-2">
              <button type="button" onClick={logout} aria-label="Close window and sign out" className="tl tl-red">×</button>
              <button type="button" onClick={() => go("data")} aria-label="Go to your data" className="tl tl-yellow">–</button>
              <button type="button" onClick={() => analysis && go("story")} aria-label="Go to shareable story" className="tl tl-green">+</button>
            </div>
            <p className="pointer-events-none absolute inset-x-0 text-center text-[13px] font-semibold text-white/85">
              {current.icon} YearWise — {current.label}
            </p>
          </div>

          <div className="flex min-h-0 flex-1">
            {/* Finder-style sidebar */}
            <aside className="hidden w-56 shrink-0 flex-col gap-5 border-r border-white/10 bg-black/20 p-3 md:flex">
              <nav aria-label="Steps">
                <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-white/45">Workflow</p>
                <ul className="space-y-0.5">
                  {STEPS.map((s, i) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => go(s.id)} disabled={locked(s.id)} aria-current={step === s.id ? "step" : undefined}
                        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] disabled:cursor-not-allowed disabled:opacity-35 ${step === s.id ? "bg-white/20 font-semibold" : "hover:bg-white/10"}`}>
                        <span aria-hidden="true">{s.icon}</span>
                        <span>{i + 1}. {s.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
              <div>
                <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-white/45">Tags</p>
                <ul className="space-y-1 px-2 text-[13px] text-white/80">
                  <li className="flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#0a84ff]" />{entries.length} records</li>
                  <li className="flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#ff453a]" />{privateCount} private</li>
                  <li className="flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#30d158]" />{analysis ? "Analysed" : "Not analysed"}</li>
                  <li className="flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#ffd60a]" />{mode === "team" ? "Team year" : "Personal year"}</li>
                </ul>
              </div>
              <p className="mt-auto px-2 text-[11px] leading-snug text-white/45">Your data stays in this browser. Private records never reach the story.</p>
            </aside>

            <div className="mac-scroll min-w-0 flex-1 overflow-y-auto p-5 md:p-7">
      <p role="status" aria-live="polite" className="sr-only">{status}</p>
      {error && <div role="alert" className="mb-4 rounded-lg border border-rose-400/50 bg-rose-500/15 p-3 text-rose-100">{error}</div>}

      <main id="main">
        {step === "data" && (
          <section aria-labelledby="h-data" className="space-y-5">
            <h1 id="h-data" ref={headingRef} tabIndex={-1} className="text-2xl font-bold">Bring your year</h1>
            <div className="grid gap-5 md:grid-cols-2">
              <Card>
                <h2 className="font-semibold">Upload files</h2>
                <p className="mt-1 text-sm text-white/60">Journal notes (.txt, .md), calendar exports (.ics), expense or activity CSVs, project logs (.json). Max 500 KB each.</p>
                <label htmlFor="files" className="mt-3 block text-sm font-medium">Choose files</label>
                <input id="files" type="file" multiple accept=".txt,.md,.csv,.ics,.json" onChange={(e) => onFiles(e.target.files)}
                  className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white/15 file:px-3 file:py-1.5 file:text-white" />
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button onClick={() => rebuild(SAMPLE_DOCS, SAMPLE_PRIVATE_MATCHES)}>Load a sample year</Button>
                  {docs.length > 0 && <Button variant="ghost" onClick={reset}>Clear everything</Button>}
                </div>
              </Card>
              <Card>
                <label htmlFor="paste" className="font-semibold">Or paste notes / a retrospective</label>
                <textarea id="paste" value={paste} onChange={(e) => setPaste(e.target.value)} rows={6} placeholder="2026-03-02 Shipped v2, team exhausted…"
                  className="mt-2 w-full rounded-lg border border-white/15 bg-black/25 p-3 text-sm" />
                <Button className="mt-2" variant="ghost" onClick={addPaste} disabled={!paste.trim()}>Add notes</Button>
              </Card>
            </div>

            {docs.length > 0 && (
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">{entries.length} evidence records from {docs.length} source{docs.length > 1 ? "s" : ""}</h2>
                    <p className="text-sm text-white/60">Tick <strong>Private</strong> on anything that must never appear in your shareable story. {privateCount} marked private.</p>
                  </div>
                  <fieldset className="flex items-center gap-3 text-sm">
                    <legend className="sr-only">Review type</legend>
                    {(["personal", "team"] as Mode[]).map((m) => (
                      <label key={m} className="flex items-center gap-1">
                        <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} /> {m === "personal" ? "Personal year" : "Team year"}
                      </label>
                    ))}
                  </fieldset>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <h3 className="text-sm font-semibold">Sources</h3>
                    <ul className="mt-2 space-y-1.5">
                      {[...new Set(entries.map((e) => e.source))].map((src) => {
                        const list = entries.filter((e) => e.source === src);
                        const allPrivate = list.every((e) => e.private);
                        return (
                          <li key={src} className="flex items-center justify-between gap-2 rounded-lg bg-black/25 px-3 py-1.5 text-sm">
                            <span>📄 {src} <span className="text-white/50">· {list.length}</span></span>
                            <button type="button" onClick={() => toggleSourcePrivate(src)} aria-pressed={allPrivate}
                              className={`rounded-full px-2.5 py-0.5 text-xs ${allPrivate ? "bg-[#ff453a]/30 text-[#ffb3ad]" : "bg-white/10 hover:bg-white/20"}`}>
                              {allPrivate ? "🔒 Private source" : "Make source private"}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  <div>
                    <label htmlFor="pwords" className="text-sm font-semibold">Private words (comma-separated)</label>
                    <p className="text-xs text-white/55">Names, places or topics to mask as [private] in the shareable story.</p>
                    <input id="pwords" value={privateWords} onChange={(e) => { setPrivateWords(e.target.value); setStory(null); }} placeholder="Priya, therapy, Goa"
                      className="mt-1.5 w-full rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-sm" />
                  </div>
                </div>
                <label htmlFor="filter" className="sr-only">Filter records</label>
                <input id="filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter records…"
                  className="mt-3 w-full rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-sm" />
                <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-white/10">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Evidence records</caption>
                    <thead className="sticky top-0 bg-[#2a2a33] text-white/60">
                      <tr><th scope="col" className="p-2">ID</th><th scope="col" className="p-2">Date</th><th scope="col" className="p-2">Record</th><th scope="col" className="p-2">Private</th></tr>
                    </thead>
                    <tbody>
                      {shownEntries.map((e) => (
                        <tr key={e.id} className={`border-t border-white/10 ${e.private ? "bg-rose-500/5" : ""}`}>
                          <td className="p-2 font-mono text-[#64b5ff]">{e.id}</td>
                          <td className="whitespace-nowrap p-2 text-white/60">{e.date ?? "—"}</td>
                          <td className="p-2"><span className="text-white/45">{e.source}:</span> {e.text}</td>
                          <td className="p-2">
                            <input type="checkbox" checked={e.private} onChange={() => togglePrivate(e.id)} aria-label={`Mark ${e.id} private`} className="h-4 w-4" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Button className="mt-4" onClick={analyze} disabled={!entries.length || busy !== null}>
                  {busy === "Analysing your year" ? "Analysing…" : analysis ? "Re-analyse my year" : "Analyse my year →"}
                </Button>
              </Card>
            )}
          </section>
        )}

        {step === "insights" && analysis && (
          <section aria-labelledby="h-ins" className="space-y-5">
            <h1 id="h-ins" ref={headingRef} tabIndex={-1} className="text-2xl font-bold">{analysis.headline}</h1>
            <p className="max-w-3xl text-white/80">{analysis.summary}</p>

            <Dashboard stats={stats} analysis={analysis} />

            {analysis.months.length > 0 && (
              <details className="rounded-xl border border-white/10 bg-white/[0.06] p-4">
                <summary className="cursor-pointer font-semibold">Month-by-month notes with evidence</summary>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {analysis.months.map((m) => (
                    <li key={m.month} className="rounded-lg bg-black/25 p-3 text-sm">
                      <strong>{m.month}</strong> · energy {m.energy > 0 ? `+${m.energy}` : m.energy} — {m.note}
                      <EvidenceList ids={m.evidence} lookup={lookup} />
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {(Object.keys(KIND_LABEL) as InsightKind[]).map((kind) => (
              <div key={kind}>
                <h2 className="mb-3 text-lg font-semibold">{KIND_LABEL[kind]}</h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {analysis[kind].map((ins, i) => (
                    <Card key={`${kind}-${i}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="font-semibold">{ins.title}{ins.date ? <span className="ml-2 text-sm text-white/60">{ins.date}</span> : null}</h3>
                        <ConfidenceBadge value={ins.confidence} />
                      </div>
                      <p className="mt-2 text-sm text-white/80">{ins.detail}</p>
                      {ins.caveat && <p className="mt-2 text-sm text-[#ffd60a]">⚠ {ins.caveat}</p>}
                      <EvidenceList ids={ins.evidence} lookup={lookup} />
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button variant="ghost" onClick={() => challenge(ins)}>Challenge this</Button>
                        <Button variant="ghost" aria-pressed={!!ins.private} onClick={() => updateInsight(kind, i, { ...ins, private: !ins.private })}>
                          {ins.private ? "Hidden from story" : "Hide from story"}
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            ))}

            {analysis.dataGaps.length > 0 && (
              <Card>
                <h2 className="font-semibold">What this review can&apos;t see</h2>
                <ul className="mt-2 list-disc pl-5 text-sm text-white/80">{analysis.dataGaps.map((g) => <li key={g}>{g}</li>)}</ul>
              </Card>
            )}
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => go("ask")}>Ask about my year →</Button>
              <Button variant="ghost" onClick={() => go("plan")}>Plan next year</Button>
            </div>
          </section>
        )}

        {step === "ask" && analysis && (
          <section aria-labelledby="h-ask" className="space-y-4">
            <h1 id="h-ask" ref={headingRef} tabIndex={-1} className="text-2xl font-bold">Ask anything, or push back</h1>
            <p className="text-white/60">Every answer cites your records. Disagree with a conclusion? Say why — YearWise will revise it if your point holds up.</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED.map((s) => <Button key={s} variant="ghost" onClick={() => ask(s)} disabled={busy !== null}>{s}</Button>)}
            </div>
            <ol className="space-y-3" aria-label="Conversation">
              {chat.map((t, i) => (
                <li key={i} className={t.role === "user" ? "ml-auto max-w-2xl rounded-2xl bg-gradient-to-b from-[#3b8cff] to-[#0a6cff] p-4" : "max-w-3xl rounded-2xl border border-white/10 bg-white/[0.06] p-4"}>
                  <p className="text-xs font-semibold text-white/60">{t.role === "user" ? "You" : "YearWise"}</p>
                  <p className="mt-1 whitespace-pre-wrap">{t.text}</p>
                  {t.reply && (
                    <>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <ConfidenceBadge value={t.reply.confidence} />
                        {t.reply.verdict !== "answer" && (
                          <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${t.reply.verdict === "revised" ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-200" : t.reply.verdict === "kept" ? "border-sky-400/40 bg-sky-400/15 text-sky-200" : "border-rose-400/40 bg-rose-400/15 text-rose-200"}`}>
                            {t.reply.verdict === "revised" ? "✏️ Revised" : t.reply.verdict === "kept" ? "🛡️ Kept — evidence holds" : "🗑️ Withdrawn"}
                          </span>
                        )}
                      </div>
                      <EvidenceList ids={t.reply.evidence} lookup={lookup} />
                      {t.reply.withdraw && (
                        <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm">
                          <p><strong>YearWise withdrew</strong> “{analysis[t.reply.withdraw.kind][t.reply.withdraw.index]?.title ?? "this insight"}” from {KIND_LABEL[t.reply.withdraw.kind]}.</p>
                          <Button className="mt-2" onClick={() => withdrawInsight(i)} disabled={t.applied}>{t.applied ? "Removed ✓" : "Remove from my insights"}</Button>
                        </div>
                      )}
                      {t.reply.revision && (
                        <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">
                          <p><strong>Proposed revision</strong> to {KIND_LABEL[t.reply.revision.kind]}: “{t.reply.revision.insight.title}”</p>
                          <p className="mt-1 text-white/80">{t.reply.revision.insight.detail}</p>
                          <Button className="mt-2" onClick={() => applyRevision(i)} disabled={t.applied}>{t.applied ? "Applied ✓" : "Apply to my insights"}</Button>
                        </div>
                      )}
                    </>
                  )}
                </li>
              ))}
              {busy === "Thinking" && <li className="text-white/60">YearWise is thinking…</li>}
            </ol>
            <form onSubmit={(e) => { e.preventDefault(); ask(question); }} className="flex gap-2">
              <label htmlFor="q" className="sr-only">Your question</label>
              <input id="q" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Which months drained me most, and why?"
                className="flex-1 rounded-lg border border-white/15 bg-black/25 px-3 py-2" maxLength={1000} />
              <VoiceButton lang={lang} onText={(text) => setQuestion((q) => (q ? `${q} ${text}` : text))} />
              <Button type="submit" disabled={!question.trim() || busy !== null}>Ask</Button>
            </form>
          </section>
        )}

        {step === "plan" && analysis && (
          <section aria-labelledby="h-plan" className="space-y-4">
            <h1 id="h-plan" ref={headingRef} tabIndex={-1} className="text-2xl font-bold">A realistic plan for next year</h1>
            <Card>
              <label htmlFor="goals" className="font-semibold">Anything you want next year to include? (optional)</label>
              <textarea id="goals" value={goals} onChange={(e) => setGoals(e.target.value)} rows={3} maxLength={1000} placeholder="Get promoted, run a half marathon, spend more time with family…"
                className="mt-2 w-full rounded-lg border border-white/15 bg-black/25 p-3 text-sm" />
              <Button className="mt-2" onClick={makePlan} disabled={busy !== null}>{busy === "Building your plan" ? "Planning…" : plan ? "Regenerate plan" : "Build my plan"}</Button>
            </Card>
            {plan && (
              <>
                <p className="text-lg font-semibold text-[#ffd60a]">{plan.intention}</p>
                <div className="grid gap-4 md:grid-cols-2">
                  {plan.quarters.map((q) => (
                    <Card key={q.quarter}>
                      <h2 className="font-semibold">{q.quarter}: {q.focus}</h2>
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
                  <Card><h2 className="font-semibold">Stop doing</h2><ul className="mt-2 list-disc pl-5 text-sm">{plan.stopDoing.map((s) => <li key={s}>{s}</li>)}</ul></Card>
                  <Card><h2 className="font-semibold">How this plan could fail</h2><ul className="mt-2 list-disc pl-5 text-sm">{plan.risks.map((s) => <li key={s}>{s}</li>)}</ul></Card>
                </div>
                <Button onClick={() => go("story")}>Create my shareable story →</Button>
              </>
            )}
          </section>
        )}

        {step === "story" && analysis && (
          <section aria-labelledby="h-story" className="space-y-4">
            <h1 id="h-story" ref={headingRef} tabIndex={-1} className="text-2xl font-bold">Your shareable year-in-review</h1>
            <button type="button" onClick={() => setShowWrapped(true)}
              className="group flex w-full items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#1db954] via-[#ff416c] to-[#8e2de2] p-5 text-left shadow-xl transition hover:brightness-110">
              <span>
                <span className="block text-sm font-bold uppercase tracking-wider text-white/85">New</span>
                <span className="block text-2xl font-black">Play your Year Wrapped ▶</span>
                <span className="block text-sm text-white/85">Story-style slides of your year, built only from public data.</span>
              </span>
              <span aria-hidden="true" className="text-5xl transition group-hover:scale-110">🎧</span>
            </button>
            <Card>
              <p className="text-sm text-white/80">
                Private records ({privateCount}) and any insight you hid or that relies on private records are removed <strong>before</strong> anything is sent to the AI, so they cannot leak into the story. {wordList.length > 0 && <>Private words masked: <strong>{wordList.join(", ")}</strong>.</>}
              </p>
              <label htmlFor="tone" className="mt-3 block text-sm font-medium">Tone</label>
              <select id="tone" value={tone} onChange={(e) => setTone(e.target.value)} className="mt-1 rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-sm">
                <option>warm and reflective</option>
                <option>professional, for LinkedIn</option>
                <option>playful and upbeat</option>
                <option>short and punchy</option>
              </select>
              <Button className="ml-2" onClick={makeStory} disabled={busy !== null}>{busy === "Writing your story" ? "Writing…" : story ? "Rewrite story" : "Write my story"}</Button>
            </Card>
            {story && (
              <Card className="space-y-3">
                <h2 className="text-xl font-bold">{story.title}</h2>
                {story.paragraphs.map((p, i) => <p key={i} className="text-white/90">{p}</p>)}
                <ul className="list-disc pl-5 text-white/80">{story.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
                <p className="text-xs text-white/45">{excluded} private record{excluded === 1 ? "" : "s"} excluded from this story.</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="ghost" onClick={copyStory}>Copy story</Button>
                  <Button variant="ghost" onClick={downloadStory}>Download .md</Button>
                </div>
              </Card>
            )}
          </section>
        )}
      </main>
            </div>
          </div>
        </div>
      </div>

      {showWrapped && analysis && (
        <Wrapped slides={buildSlides(entries, analysis, story, plan, wordList)} onClose={() => setShowWrapped(false)} />
      )}

      {/* Dock */}
      <nav aria-label="Dock" className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-2">
        <ul className="glass flex items-end gap-2 rounded-2xl px-3 pb-2 pt-2 shadow-2xl">
          {STEPS.map((s) => (
            <li key={s.id} className="dock-item relative">
              <button type="button" onClick={() => go(s.id)} disabled={locked(s.id)} aria-label={s.label} aria-current={step === s.id ? "step" : undefined}
                className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${s.tint} text-2xl shadow-lg ring-1 ring-white/25 disabled:cursor-not-allowed disabled:grayscale disabled:opacity-40`}>
                <span aria-hidden="true">{s.icon}</span>
              </button>
              <span className="dock-tip glass-strong absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-0.5 text-xs">{s.label}</span>
              <span aria-hidden="true" className={`absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${step === s.id ? "bg-white/90" : "bg-transparent"}`} />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
