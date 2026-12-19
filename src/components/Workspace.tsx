"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildEntries } from "@/lib/parse";
import { SAMPLE_DOCS, SAMPLE_PRIVATE_MATCHES } from "@/lib/sample";
import type { Analysis, ChatMessage, ChatReply, Entry, Insight, InsightKind, Mode, Plan, Story } from "@/lib/types";
import { Button, Card, ConfidenceBadge, EvidenceList } from "./ui";

type Step = "data" | "insights" | "ask" | "plan" | "story";
type Doc = { name: string; content: string };
type Turn = ChatMessage & { reply?: ChatReply; applied?: boolean };

const STEPS: { id: Step; label: string }[] = [
  { id: "data", label: "1. Your data" },
  { id: "insights", label: "2. Insights" },
  { id: "ask", label: "3. Ask & challenge" },
  { id: "plan", label: "4. Next-year plan" },
  { id: "story", label: "5. Shareable story" },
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
  const [excluded, setExcluded] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [filter, setFilter] = useState("");
  const hydrated = useRef(false);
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
        setMode(saved.mode ?? "personal"); setDocs(saved.docs ?? []); setEntries(saved.entries ?? []);
        setAnalysis(saved.analysis ?? null); setChat(saved.chat ?? []); setPlan(saved.plan ?? null); setStory(saved.story ?? null);
      }
    } catch { /* ignore corrupt state */ }
    hydrated.current = true;
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, docs, entries, analysis, chat, plan, story }));
  }, [mode, docs, entries, analysis, chat, plan, story]);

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
    const res = await run("Analysing your year", () => post<{ analysis: Analysis }>("/api/analyze", { entries, mode }));
    if (res) { setAnalysis(res.analysis); setPlan(null); setStory(null); go("insights"); }
  }

  async function ask(q: string) {
    if (!analysis || !q.trim()) return;
    const history = chat.map(({ role, text }) => ({ role, text }));
    setChat((c) => [...c, { role: "user", text: q }]);
    setQuestion("");
    const res = await run("Thinking", () => post<{ reply: ChatReply }>("/api/chat", { entries, analysis, history, question: q, mode }));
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
    const res = await run("Building your plan", () => post<{ plan: Plan }>("/api/plan", { entries, analysis, goals, mode }));
    if (res) setPlan(res.plan);
  }

  async function makeStory() {
    const res = await run("Writing your story", () => post<{ story: Story; excluded: number }>("/api/story", { entries, analysis, tone, mode }));
    if (res) { setStory(res.story); setExcluded(res.excluded); }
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

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-3 py-5">
        <div>
          <p className="text-xl font-bold"><span className="text-amber-300">Year</span>Wise</p>
          <p className="text-xs text-slate-400">Honest, evidence-backed year in review · powered by Gemini</p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-slate-400">Signed in as {user}</span>
          <Button variant="ghost" onClick={logout}>Sign out</Button>
        </div>
      </header>

      <nav aria-label="Steps" className="mb-6 flex flex-wrap gap-2">
        {STEPS.map((s) => (
          <button key={s.id} type="button" onClick={() => go(s.id)} disabled={locked(s.id)} aria-current={step === s.id ? "step" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 ${step === s.id ? "bg-amber-300 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>
            {s.label}
          </button>
        ))}
      </nav>

      <p role="status" aria-live="polite" className="sr-only">{status}</p>
      {error && <div role="alert" className="mb-4 rounded-lg border border-rose-500/50 bg-rose-500/10 p-3 text-rose-200">{error}</div>}

      <main id="main">
        {step === "data" && (
          <section aria-labelledby="h-data" className="space-y-5">
            <h1 id="h-data" ref={headingRef} tabIndex={-1} className="text-2xl font-bold">Bring your year</h1>
            <div className="grid gap-5 md:grid-cols-2">
              <Card>
                <h2 className="font-semibold">Upload files</h2>
                <p className="mt-1 text-sm text-slate-400">Journal notes (.txt, .md), calendar exports (.ics), expense or activity CSVs, project logs (.json). Max 500 KB each.</p>
                <label htmlFor="files" className="mt-3 block text-sm font-medium">Choose files</label>
                <input id="files" type="file" multiple accept=".txt,.md,.csv,.ics,.json" onChange={(e) => onFiles(e.target.files)}
                  className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-700 file:px-3 file:py-2 file:text-slate-100" />
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button onClick={() => rebuild(SAMPLE_DOCS, SAMPLE_PRIVATE_MATCHES)}>Load a sample year</Button>
                  {docs.length > 0 && <Button variant="ghost" onClick={reset}>Clear everything</Button>}
                </div>
              </Card>
              <Card>
                <label htmlFor="paste" className="font-semibold">Or paste notes / a retrospective</label>
                <textarea id="paste" value={paste} onChange={(e) => setPaste(e.target.value)} rows={6} placeholder="2026-03-02 Shipped v2, team exhausted…"
                  className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm" />
                <Button className="mt-2" variant="ghost" onClick={addPaste} disabled={!paste.trim()}>Add notes</Button>
              </Card>
            </div>

            {docs.length > 0 && (
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">{entries.length} evidence records from {docs.length} source{docs.length > 1 ? "s" : ""}</h2>
                    <p className="text-sm text-slate-400">Tick <strong>Private</strong> on anything that must never appear in your shareable story. {privateCount} marked private.</p>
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
                <label htmlFor="filter" className="sr-only">Filter records</label>
                <input id="filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter records…"
                  className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm" />
                <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-slate-800">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Evidence records</caption>
                    <thead className="sticky top-0 bg-slate-900 text-slate-400">
                      <tr><th scope="col" className="p-2">ID</th><th scope="col" className="p-2">Date</th><th scope="col" className="p-2">Record</th><th scope="col" className="p-2">Private</th></tr>
                    </thead>
                    <tbody>
                      {shownEntries.map((e) => (
                        <tr key={e.id} className={`border-t border-slate-800 ${e.private ? "bg-rose-500/5" : ""}`}>
                          <td className="p-2 font-mono text-amber-300">{e.id}</td>
                          <td className="whitespace-nowrap p-2 text-slate-400">{e.date ?? "—"}</td>
                          <td className="p-2"><span className="text-slate-500">{e.source}:</span> {e.text}</td>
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
            <p className="max-w-3xl text-slate-300">{analysis.summary}</p>

            {analysis.months.length > 0 && (
              <Card>
                <h2 className="font-semibold">Energy by month</h2>
                <p className="text-sm text-slate-400">−5 draining · +5 energising. Expand a month for the evidence.</p>
                <div className="mt-4 flex h-40 items-center gap-2" aria-hidden="true">
                  {analysis.months.map((m) => (
                    <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-center">
                      <div className="flex h-1/2 w-full items-end">{m.energy > 0 && <div className="w-full rounded-t bg-emerald-400" style={{ height: `${m.energy * 20}%` }} />}</div>
                      <div className="flex h-1/2 w-full items-start border-t border-slate-600">{m.energy < 0 && <div className="w-full rounded-b bg-rose-400" style={{ height: `${-m.energy * 20}%` }} />}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-1 flex gap-2 text-center text-xs text-slate-400" aria-hidden="true">
                  {analysis.months.map((m) => <span key={m.month} className="flex-1">{m.month.slice(5)}</span>)}
                </div>
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {analysis.months.map((m) => (
                    <li key={m.month} className="rounded-lg bg-slate-950/60 p-3 text-sm">
                      <strong>{m.month}</strong> · energy {m.energy > 0 ? `+${m.energy}` : m.energy} — {m.note}
                      <EvidenceList ids={m.evidence} lookup={lookup} />
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {(Object.keys(KIND_LABEL) as InsightKind[]).map((kind) => (
              <div key={kind}>
                <h2 className="mb-3 text-lg font-semibold">{KIND_LABEL[kind]}</h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {analysis[kind].map((ins, i) => (
                    <Card key={`${kind}-${i}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="font-semibold">{ins.title}{ins.date ? <span className="ml-2 text-sm text-slate-400">{ins.date}</span> : null}</h3>
                        <ConfidenceBadge value={ins.confidence} />
                      </div>
                      <p className="mt-2 text-sm text-slate-300">{ins.detail}</p>
                      {ins.caveat && <p className="mt-2 text-sm text-amber-200">⚠ {ins.caveat}</p>}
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
                <ul className="mt-2 list-disc pl-5 text-sm text-slate-300">{analysis.dataGaps.map((g) => <li key={g}>{g}</li>)}</ul>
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
            <p className="text-slate-400">Every answer cites your records. Disagree with a conclusion? Say why — YearWise will revise it if your point holds up.</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED.map((s) => <Button key={s} variant="ghost" onClick={() => ask(s)} disabled={busy !== null}>{s}</Button>)}
            </div>
            <ol className="space-y-3" aria-label="Conversation">
              {chat.map((t, i) => (
                <li key={i} className={t.role === "user" ? "ml-auto max-w-2xl rounded-2xl bg-amber-300/15 p-4" : "max-w-3xl rounded-2xl border border-slate-800 bg-slate-900 p-4"}>
                  <p className="text-xs font-semibold text-slate-400">{t.role === "user" ? "You" : "YearWise"}</p>
                  <p className="mt-1 whitespace-pre-wrap">{t.text}</p>
                  {t.reply && (
                    <>
                      <div className="mt-2"><ConfidenceBadge value={t.reply.confidence} /></div>
                      <EvidenceList ids={t.reply.evidence} lookup={lookup} />
                      {t.reply.revision && (
                        <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">
                          <p><strong>Proposed revision</strong> to {KIND_LABEL[t.reply.revision.kind]}: “{t.reply.revision.insight.title}”</p>
                          <p className="mt-1 text-slate-300">{t.reply.revision.insight.detail}</p>
                          <Button className="mt-2" onClick={() => applyRevision(i)} disabled={t.applied}>{t.applied ? "Applied ✓" : "Apply to my insights"}</Button>
                        </div>
                      )}
                    </>
                  )}
                </li>
              ))}
              {busy === "Thinking" && <li className="text-slate-400">YearWise is thinking…</li>}
            </ol>
            <form onSubmit={(e) => { e.preventDefault(); ask(question); }} className="flex gap-2">
              <label htmlFor="q" className="sr-only">Your question</label>
              <input id="q" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Which months drained me most, and why?"
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2" maxLength={1000} />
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
                className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm" />
              <Button className="mt-2" onClick={makePlan} disabled={busy !== null}>{busy === "Building your plan" ? "Planning…" : plan ? "Regenerate plan" : "Build my plan"}</Button>
            </Card>
            {plan && (
              <>
                <p className="text-lg font-semibold text-amber-200">{plan.intention}</p>
                <div className="grid gap-4 md:grid-cols-2">
                  {plan.quarters.map((q) => (
                    <Card key={q.quarter}>
                      <h2 className="font-semibold">{q.quarter}: {q.focus}</h2>
                      <ul className="mt-2 space-y-3">
                        {q.actions.map((a) => (
                          <li key={a.action} className="text-sm">
                            <p className="font-medium">{a.action}</p>
                            <p className="text-slate-400">{a.why}</p>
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
            <Card>
              <p className="text-sm text-slate-300">
                Private records ({privateCount}) and any insight you hid or that relies on private records are removed <strong>before</strong> anything is sent to the AI, so they cannot leak into the story.
              </p>
              <label htmlFor="tone" className="mt-3 block text-sm font-medium">Tone</label>
              <select id="tone" value={tone} onChange={(e) => setTone(e.target.value)} className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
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
                {story.paragraphs.map((p, i) => <p key={i} className="text-slate-200">{p}</p>)}
                <ul className="list-disc pl-5 text-slate-300">{story.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
                <p className="text-xs text-slate-500">{excluded} private record{excluded === 1 ? "" : "s"} excluded from this story.</p>
                <Button variant="ghost" onClick={copyStory}>Copy story</Button>
              </Card>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
