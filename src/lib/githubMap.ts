/** Pure, side-effect-free parts of the GitHub import: input schema and response → evidence rows. */
import { z } from "zod";
import type { ExtractedDoc } from "./types";

export type GithubRow = ExtractedDoc["rows"][number];

export const GITHUB_USERNAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
export const MAX_GITHUB_ROWS = 120;
const MAX_TEXT = 300;
const MAX_SAMPLE = 60;
const SAMPLES = 3;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const githubRequest = z.object({
  username: z.string().trim().regex(GITHUB_USERNAME, "Enter a valid GitHub username."),
  year: z.coerce
    .number()
    .int()
    .min(2008, "GitHub data starts in 2008.")
    .refine((y) => y <= new Date().getFullYear(), "That year has not happened yet.")
    .default(() => new Date().getFullYear()),
});

export interface GithubRepo {
  name: string;
  full_name?: string;
  language?: string | null;
  description?: string | null;
  created_at?: string | null;
  pushed_at?: string | null;
}

export interface GithubCommitItem {
  commit: { message: string; committer?: { date?: string } | null; author?: { date?: string } | null };
  repository?: { name?: string; full_name?: string } | null;
}

export interface GithubPrItem {
  title: string;
  state: string;
  created_at: string;
  repository_url?: string;
  pull_request?: { merged_at?: string | null } | null;
}

export interface GithubSearch<T> {
  total_count: number;
  incomplete_results?: boolean;
  items: T[];
}

export interface GithubData {
  repos: GithubRepo[];
  commits: GithubSearch<GithubCommitItem>;
  prs: GithubSearch<GithubPrItem>;
}

export interface GithubSummary {
  commits: number;
  prs: number;
  repos: number;
}

export interface GithubResult {
  rows: GithubRow[];
  summary: GithubSummary;
  note: string;
}

const clip = (text: string, max = MAX_TEXT) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const day = (iso?: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null);
const inYear = (iso: string | null | undefined, year: number) => day(iso)?.startsWith(`${year}-`) ?? false;
const lang = (r: GithubRepo) => (r.language ? ` (${r.language})` : "");
const row = (date: string | null, text: string): GithubRow => ({ date, text: clip(text), category: "productivity" });

/** "owner/repo" from a PR's repository_url (https://api.github.com/repos/owner/repo). */
function repoFromUrl(url?: string): string {
  const m = url?.match(/\/repos\/([^/]+\/[^/]+)$/);
  return m?.[1] ?? "unknown repo";
}

function repoRows(repos: GithubRepo[], year: number): GithubRow[] {
  const created: GithubRow[] = [];
  const worked: GithubRow[] = [];
  for (const r of repos) {
    if (inYear(r.created_at, year)) {
      created.push(row(day(r.created_at), `Created repo ${r.name}${lang(r)}${r.description ? `: ${r.description}` : ""}`));
    } else if (inYear(r.pushed_at, year)) {
      worked.push(row(day(r.pushed_at), `Worked on repo ${r.name}${lang(r)}, last push ${day(r.pushed_at)}`));
    }
  }
  return [...created, ...worked];
}

function prRows(prs: GithubPrItem[], year: number): GithubRow[] {
  return prs
    .filter((p) => inYear(p.created_at, year))
    .map((p) => {
      const status = p.pull_request?.merged_at ? "merged" : p.state === "open" ? "open" : "closed";
      return row(day(p.created_at), `PR in ${repoFromUrl(p.repository_url)}: ${p.title} (${status})`);
    });
}

/** One row per repo per month, so 100 commits become a handful of readable records. */
function commitRows(commits: GithubCommitItem[], year: number): GithubRow[] {
  const groups = new Map<string, { month: string; repo: string; count: number; samples: string[] }>();
  for (const c of commits) {
    const date = day(c.commit.committer?.date ?? c.commit.author?.date);
    if (!date || !inYear(date, year)) continue;
    const month = date.slice(0, 7);
    const repo = c.repository?.name ?? c.repository?.full_name ?? "unknown repo";
    const key = `${month}|${repo}`;
    const g = groups.get(key) ?? { month, repo, count: 0, samples: [] };
    g.count++;
    const msg = clip((c.commit.message.split("\n")[0] ?? "").trim(), MAX_SAMPLE);
    if (msg && g.samples.length < SAMPLES) g.samples.push(msg);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => {
    const name = MONTHS[Number(g.month.slice(5, 7)) - 1];
    const samples = g.samples.length ? `: ${g.samples.map((s) => `'${s}'`).join(", ")}` : "";
    return row(g.month, `${g.count} commit${g.count === 1 ? "" : "s"} to repo ${g.repo} in ${name}${samples}`);
  });
}

/** Turns the three GitHub responses into evidence rows for one year (capped, newest first). */
export function githubToRows(data: GithubData, year: number): GithubRow[] {
  const all = [...repoRows(data.repos, year), ...prRows(data.prs.items, year), ...commitRows(data.commits.items, year)];
  return all.slice(0, MAX_GITHUB_ROWS).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/** Rows plus totals, and a note when the search APIs returned only part of the year. */
export function githubResult(data: GithubData, year: number): GithubResult {
  const rows = githubToRows(data, year);
  const repos = data.repos.filter((r) => inYear(r.created_at, year) || inYear(r.pushed_at, year)).length;
  const notes: string[] = [];
  const truncated = (label: string, s: GithubSearch<unknown>) => {
    if (s.total_count > s.items.length) notes.push(`Showing the latest ${s.items.length} of ${s.total_count} ${label}`);
  };
  truncated("commits", data.commits);
  truncated("pull requests", data.prs);
  return { rows, summary: { commits: data.commits.total_count, prs: data.prs.total_count, repos }, note: notes.join(". ") };
}
