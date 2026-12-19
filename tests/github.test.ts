import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE, createSession } from "@/lib/auth";
import { type GithubData, MAX_GITHUB_ROWS, githubRequest, githubResult, githubToRows } from "@/lib/githubMap";
import { resetRateLimits } from "@/lib/rateLimit";

const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === SESSION_COOKIE && cookie.value ? { value: cookie.value } : undefined) }),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));

const { POST } = await import("@/app/api/github/route");

const commit = (date: string, message: string, repo = "yearwise") => ({
  commit: { message, committer: { date } },
  repository: { name: repo, full_name: `dev/${repo}` },
});

const fixture = (): GithubData => ({
  repos: [
    {
      name: "yearwise",
      language: "TypeScript",
      description: "Year in review",
      created_at: "2026-03-02T10:00:00Z",
      pushed_at: "2026-12-01T10:00:00Z",
    },
    { name: "dotfiles", language: null, description: null, created_at: "2021-05-01T10:00:00Z", pushed_at: "2026-06-15T10:00:00Z" },
    { name: "old", language: "Go", created_at: "2019-01-01T00:00:00Z", pushed_at: "2020-01-01T00:00:00Z" },
  ],
  commits: {
    total_count: 840,
    items: [
      commit("2026-03-20T10:00:00Z", "Add upload slots\n\nlong body"),
      commit("2026-03-10T10:00:00Z", "Fix login"),
      commit("2026-03-05T10:00:00Z", "x".repeat(100)),
      commit("2026-03-01T10:00:00Z", "Initial commit"),
      commit("2026-04-01T10:00:00Z", "Tweak", "dotfiles"),
      commit("2025-12-31T10:00:00Z", "Last year"),
    ],
  },
  prs: {
    total_count: 3,
    items: [
      {
        title: "Add charts",
        state: "closed",
        created_at: "2026-05-01T00:00:00Z",
        repository_url: "https://api.github.com/repos/vercel/next.js",
        pull_request: { merged_at: "2026-05-02T00:00:00Z" },
      },
      {
        title: "WIP",
        state: "open",
        created_at: "2026-07-01T00:00:00Z",
        repository_url: "https://api.github.com/repos/dev/yearwise",
        pull_request: { merged_at: null },
      },
      {
        title: "Nope",
        state: "closed",
        created_at: "2026-08-01T00:00:00Z",
        repository_url: "https://api.github.com/repos/dev/yearwise",
        pull_request: { merged_at: null },
      },
    ],
  },
});

describe("githubToRows", () => {
  const rows = githubToRows(fixture(), 2026);
  const texts = rows.map((r) => r.text);

  it("separates repos created this year from repos only worked on", () => {
    expect(texts).toContain("Created repo yearwise (TypeScript): Year in review");
    expect(texts).toContain("Worked on repo dotfiles, last push 2026-06-15");
    expect(texts.some((t) => t.includes("repo old"))).toBe(false);
    expect(rows.find((r) => r.text.startsWith("Created"))?.date).toBe("2026-03-02");
  });

  it("rolls commits up to one row per repo per month with up to 3 short samples", () => {
    const march = rows.find((r) => r.text.includes("in March"));
    expect(march?.date).toBe("2026-03");
    expect(march?.text).toMatch(/^4 commits to repo yearwise in March: 'Add upload slots', 'Fix login', 'x+…'$/);
    expect(march?.text).not.toContain("Initial commit");
    expect(march?.text).not.toContain("long body");
    expect(march!.text.match(/'(x+…)'/)![1].length).toBeLessThanOrEqual(60);
    expect(texts).toContain("1 commit to repo dotfiles in April: 'Tweak'");
    expect(texts.some((t) => t.includes("Last year"))).toBe(false);
  });

  it("labels PR states", () => {
    expect(texts).toContain("PR in vercel/next.js: Add charts (merged)");
    expect(texts).toContain("PR in dev/yearwise: WIP (open)");
    expect(texts).toContain("PR in dev/yearwise: Nope (closed)");
  });

  it("tags every row as productivity, clips text and filters by year", () => {
    expect(rows.every((r) => r.category === "productivity" && r.text.length <= 300)).toBe(true);
    expect(githubToRows(fixture(), 2020)).toEqual([
      { date: "2020-01-01", text: "Worked on repo old (Go), last push 2020-01-01", category: "productivity" },
    ]);
    const long = fixture();
    long.repos = [{ name: "big", description: "d".repeat(1000), created_at: "2026-01-01T00:00:00Z" }];
    expect(githubToRows(long, 2026)[0].text.length).toBeLessThanOrEqual(300);
  });

  it("caps the output at 120 rows", () => {
    const many = fixture();
    many.prs.items = Array.from({ length: 200 }, (_, i) => ({ title: `PR ${i}`, state: "open", created_at: "2026-02-01T00:00:00Z" }));
    expect(githubToRows(many, 2026)).toHaveLength(MAX_GITHUB_ROWS);
  });

  it("summarises totals and notes truncated searches", () => {
    const res = githubResult(fixture(), 2026);
    expect(res.summary).toEqual({ commits: 840, prs: 3, repos: 2 });
    expect(res.note).toBe("Showing the latest 6 of 840 commits");
  });
});

describe("githubRequest schema", () => {
  it("accepts valid usernames and defaults the year", () => {
    expect(githubRequest.parse({ username: "octo-cat" })).toEqual({ username: "octo-cat", year: new Date().getFullYear() });
    expect(githubRequest.parse({ username: "A1", year: 2015 }).year).toBe(2015);
  });

  it.each(["a/../b", "a b", "-lead", "trail-", "dou--ble", "a".repeat(40), "", "a?q=1", "a%2Fb", "<script>"])("rejects %j", (username) => {
    expect(githubRequest.safeParse({ username }).success).toBe(false);
  });

  it("rejects out-of-range years", () => {
    expect(githubRequest.safeParse({ username: "a", year: 2007 }).success).toBe(false);
    expect(githubRequest.safeParse({ username: "a", year: new Date().getFullYear() + 1 }).success).toBe(false);
    expect(githubRequest.safeParse({ username: "a", year: 2020.5 }).success).toBe(false);
  });
});

describe("POST /api/github", () => {
  const fetchMock = vi.fn();
  const post = (body: unknown) => new Request("http://test/api/github", { method: "POST", body: JSON.stringify(body) });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  beforeEach(() => {
    resetRateLimits();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    cookie.value = createSession("demo@yearwise.app");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("returns rows, summary and note from three GitHub calls", async () => {
    const f = fixture();
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/repos?") ? json(f.repos) : url.includes("search/commits") ? json(f.commits) : json(f.prs),
    );
    const res = await POST(post({ username: "octocat", year: 2026 }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.summary).toEqual({ commits: 840, prs: 3, repos: 2 });
    expect(body.rows.length).toBeGreaterThan(5);
    expect(body.note).toMatch(/840 commits/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.github.com/users/octocat/repos?per_page=100&sort=pushed");
    expect(init.headers).toMatchObject({ Accept: "application/vnd.github+json", "User-Agent": "YearWise" });
    expect(String(fetchMock.mock.calls[1][0])).toContain("committer-date:2026-01-01..2026-12-31");
  });

  it("maps 404 to user not found", async () => {
    fetchMock.mockResolvedValue(json({ message: "Not Found" }, 404));
    const res = await POST(post({ username: "nobody-here", year: 2026 }));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("GitHub user not found");
  });

  it("maps 403 to a rate-limit message", async () => {
    fetchMock.mockResolvedValue(json({ message: "rate limited" }, 403));
    const res = await POST(post({ username: "octocat", year: 2026 }));
    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe("GitHub rate limit reached, try again in a minute");
  });

  it("rejects unauthenticated and invalid requests without calling GitHub", async () => {
    expect((await POST(post({ username: "a/../b" }))).status).toBe(400);
    cookie.value = undefined;
    expect((await POST(post({ username: "octocat" }))).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
