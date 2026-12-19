"use client";

import { useMemo, useState } from "react";
import { SAMPLE_DOCS, SAMPLE_PRIVATE_MATCHES } from "@/lib/sample";
import type { Mode } from "@/lib/types";
import { filterEntries } from "@/lib/workspace";
import { INPUT_CLASS, MAX_FILE_BYTES } from "../workspace/constants";
import { TASK, type WorkspaceApi } from "../workspace/useWorkspace";
import { Button, Card, StepHeading } from "../ui";

interface DataStepProps {
  ws: WorkspaceApi;
  headingRef: React.Ref<HTMLHeadingElement>;
  onAnalysed: () => void;
}

const MODES: { value: Mode; label: string }[] = [
  { value: "personal", label: "Personal year" },
  { value: "team", label: "Team year" },
];

/** Step 1: upload or paste sources, review evidence records and choose what is private. */
export default function DataStep({ ws, headingRef, onAnalysed }: DataStepProps) {
  const { state, dispatch, busy } = ws;
  const { docs, entries, mode, privateWords, analysis } = state;
  const [paste, setPaste] = useState("");
  const [filter, setFilter] = useState("");

  const privateCount = entries.filter((e) => e.private).length;
  const shown = useMemo(() => filterEntries(entries, filter), [entries, filter]);
  const sources = useMemo(() => [...new Set(entries.map((e) => e.source))], [entries]);

  async function onFiles(files: FileList | null) {
    if (!files) return;
    const added = [];
    for (const file of Array.from(files)) {
      if (file.size > MAX_FILE_BYTES) {
        ws.setError(`${file.name} is larger than 500 KB and was skipped.`);
        continue;
      }
      added.push({ name: file.name, content: await file.text() });
    }
    ws.setSources([...docs, ...added]);
  }

  function addPaste() {
    if (!paste.trim()) return;
    ws.setSources([...docs, { name: `notes-${docs.length + 1}.txt`, content: paste }]);
    setPaste("");
  }

  async function analyze() {
    if (await ws.analyze()) onAnalysed();
  }

  return (
    <section aria-labelledby="h-data" className="space-y-5">
      <StepHeading id="h-data" headingRef={headingRef}>
        Bring your year
      </StepHeading>
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Upload files</h2>
          <p className="mt-1 text-sm text-white/60">
            Journal notes (.txt, .md), calendar exports (.ics), expense or activity CSVs, project logs (.json). Max 500 KB each.
          </p>
          <label htmlFor="files" className="mt-3 block text-sm font-medium">
            Choose files
          </label>
          <input
            id="files"
            type="file"
            multiple
            accept=".txt,.md,.csv,.ics,.json"
            onChange={(e) => onFiles(e.target.files)}
            className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-white/15 file:px-3 file:py-1.5 file:text-white"
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => ws.setSources(SAMPLE_DOCS, SAMPLE_PRIVATE_MATCHES)}>Load a sample year</Button>
            {docs.length > 0 && (
              <Button variant="ghost" onClick={ws.reset}>
                Clear everything
              </Button>
            )}
          </div>
        </Card>
        <Card>
          <label htmlFor="paste" className="font-semibold">
            Or paste notes / a retrospective
          </label>
          <textarea
            id="paste"
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={6}
            placeholder="2026-03-02 Shipped v2, team exhausted…"
            className={`mt-2 ${INPUT_CLASS} p-3`}
          />
          <Button className="mt-2" variant="ghost" onClick={addPaste} disabled={!paste.trim()}>
            Add notes
          </Button>
        </Card>
      </div>

      {docs.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                {entries.length} evidence records from {docs.length} source{docs.length > 1 ? "s" : ""}
              </h2>
              <p className="text-sm text-white/60">
                Tick <strong>Private</strong> on anything that must never appear in your shareable story. {privateCount} marked private.
              </p>
            </div>
            <fieldset className="flex items-center gap-3 text-sm">
              <legend className="sr-only">Review type</legend>
              {MODES.map((m) => (
                <label key={m.value} className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="mode"
                    value={m.value}
                    checked={mode === m.value}
                    onChange={() => dispatch({ type: "setMode", mode: m.value })}
                  />{" "}
                  {m.label}
                </label>
              ))}
            </fieldset>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold">Sources</h3>
              <ul className="mt-2 space-y-1.5">
                {sources.map((src) => {
                  const list = entries.filter((e) => e.source === src);
                  const allPrivate = list.every((e) => e.private);
                  return (
                    <li key={src} className="flex items-center justify-between gap-2 rounded-lg bg-black/25 px-3 py-1.5 text-sm">
                      <span>
                        📄 {src} <span className="text-white/50">· {list.length}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => dispatch({ type: "toggleSourcePrivate", source: src })}
                        aria-pressed={allPrivate}
                        className={`rounded-full px-2.5 py-0.5 text-xs ${allPrivate ? "bg-[#ff453a]/30 text-[#ffb3ad]" : "bg-white/10 hover:bg-white/20"}`}
                      >
                        {allPrivate ? "🔒 Private source" : "Make source private"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div>
              <label htmlFor="pwords" className="text-sm font-semibold">
                Private words (comma-separated)
              </label>
              <p id="pwords-hint" className="text-xs text-white/55">
                Names, places or topics to mask as [private] in the shareable story.
              </p>
              <input
                id="pwords"
                aria-describedby="pwords-hint"
                value={privateWords}
                onChange={(e) => dispatch({ type: "setPrivateWords", value: e.target.value })}
                placeholder="Priya, therapy, Goa"
                className={`mt-1.5 ${INPUT_CLASS}`}
              />
            </div>
          </div>

          <label htmlFor="filter" className="sr-only">
            Filter records
          </label>
          <input
            id="filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter records…"
            className={`mt-3 ${INPUT_CLASS}`}
          />
          <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-white/10">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Evidence records</caption>
              <thead className="sticky top-0 bg-[#2a2a33] text-white/60">
                <tr>
                  <th scope="col" className="p-2">
                    ID
                  </th>
                  <th scope="col" className="p-2">
                    Date
                  </th>
                  <th scope="col" className="p-2">
                    Record
                  </th>
                  <th scope="col" className="p-2">
                    Private
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id} className={`border-t border-white/10 ${e.private ? "bg-rose-500/5" : ""}`}>
                    <td className="p-2 font-mono text-[#64b5ff]">{e.id}</td>
                    <td className="whitespace-nowrap p-2 text-white/60">{e.date ?? "—"}</td>
                    <td className="p-2">
                      <span className="text-white/45">{e.source}:</span> {e.text}
                    </td>
                    <td className="p-2">
                      <input
                        type="checkbox"
                        checked={e.private}
                        onChange={() => dispatch({ type: "togglePrivate", id: e.id })}
                        aria-label={`Mark ${e.id} private`}
                        className="h-4 w-4"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button className="mt-4" onClick={analyze} disabled={!entries.length || busy !== null}>
            {busy === TASK.analyze ? "Analysing…" : analysis ? "Re-analyse my year" : "Analyse my year →"}
          </Button>
        </Card>
      )}
    </section>
  );
}
