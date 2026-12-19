"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui";
import { INPUT_CLASS } from "@/components/workspace/constants";
import { postJson } from "@/lib/client";
import Spinner from "./Spinner";
import type { GithubResult } from "@/lib/githubMap";
import type { ExtractedDoc, SourceDoc } from "@/lib/types";

interface GithubImportProps {
  year?: number;
  onImported: (doc: SourceDoc) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

/** Inline form that imports a year of GitHub activity as productivity evidence records. */
export default function GithubImport({ year, onImported, onError, disabled }: GithubImportProps) {
  const id = useId();
  const [username, setUsername] = useState("");
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = username.trim();
    if (!name || working) return;
    setWorking(true);
    setStatus(`Importing GitHub activity for ${name}…`);
    try {
      const res = await postJson<GithubResult>("/api/github", { username: name, year: year ?? new Date().getFullYear() });
      if (!res.rows.length) {
        setStatus("");
        onError(`No GitHub activity found for ${name}${year ? ` in ${year}` : ""}.`);
        return;
      }
      const extract: ExtractedDoc = { kind: "yearwise-extract", rows: res.rows };
      onImported({ name: `github-${name}`, category: "productivity", content: JSON.stringify(extract) });
      const { commits, prs, repos } = res.summary;
      setStatus(`Imported ${res.rows.length} records: ${commits} commits, ${prs} PRs, ${repos} repos.${res.note ? ` ${res.note}.` : ""}`);
    } catch (err) {
      setStatus("");
      onError(err instanceof Error ? err.message : "GitHub import failed.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-2 space-y-1">
      <label htmlFor={`${id}-user`} className="block text-xs text-white/75">
        GitHub username
      </label>
      <div className="flex gap-2">
        <input
          id={`${id}-user`}
          className={INPUT_CLASS}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="octocat"
          autoComplete="off"
          spellCheck={false}
          maxLength={39}
          disabled={disabled || working}
        />
        <Button type="submit" className="shrink-0" disabled={disabled || working || !username.trim()}>
          {working ? (
            <span className="inline-flex items-center gap-1.5">
              <Spinner /> Importing…
            </span>
          ) : (
            "Import activity"
          )}
        </Button>
      </div>
      <p aria-live="polite" className="min-h-4 text-xs text-white/70">
        {status}
      </p>
    </form>
  );
}
