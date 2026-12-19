import "server-only";
import { GeminiError } from "./gemini";
import { GITHUB_USERNAME, githubResult, type GithubData, type GithubResult } from "./githubMap";

export { githubRequest, githubToRows, githubResult } from "./githubMap";

const API = "https://api.github.com";
const TIMEOUT_MS = 10_000;

/**
 * A GitHub failure with a user-facing message and HTTP status. It extends GeminiError only so the
 * shared protectedRoute error mapper (api.ts) already returns `{ error }` with this status.
 */
export class GithubError extends GeminiError {
  constructor(message: string, status = 502) {
    super(message, status);
    this.name = "GithubError";
  }
}

function headers(): HeadersInit {
  const h: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "YearWise" };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

async function getJson<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch {
    throw new GithubError("Could not reach GitHub, try again shortly.", 504);
  }
  if (res.status === 404) throw new GithubError("GitHub user not found", 404);
  if (res.status === 403 || res.status === 429) throw new GithubError("GitHub rate limit reached, try again in a minute", 429);
  if (res.status === 422) throw new GithubError("GitHub user not found", 404); // search rejects unknown authors
  if (!res.ok) throw new GithubError("GitHub request failed, try again shortly.", 502);
  return (await res.json()) as T;
}

/** Fetches one user's repos, commits and PRs for a year (3 GitHub REST calls) and maps them to rows. */
export async function fetchGithubYear(username: string, year: number): Promise<GithubResult> {
  if (!GITHUB_USERNAME.test(username)) throw new GithubError("Enter a valid GitHub username.", 400);
  const u = encodeURIComponent(username);
  const range = `${year}-01-01..${year}-12-31`;
  // Repos first: a 404 here means the user does not exist, so the searches are skipped.
  const repos = await getJson<GithubData["repos"]>(`${API}/users/${u}/repos?per_page=100&sort=pushed`);
  const [commits, prs] = await Promise.all([
    getJson<GithubData["commits"]>(
      `${API}/search/commits?q=author:${u}+committer-date:${range}&sort=committer-date&order=desc&per_page=100`,
    ),
    getJson<GithubData["prs"]>(`${API}/search/issues?q=author:${u}+type:pr+created:${range}&per_page=100`),
  ]);
  return githubResult({ repos: Array.isArray(repos) ? repos : [], commits, prs }, year);
}
