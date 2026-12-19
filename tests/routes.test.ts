import { beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE, createSession } from "@/lib/auth";
import { resetRateLimits } from "@/lib/rateLimit";
import { analysis, entries } from "./fixtures/data";

// Route handlers read the session cookie through next/headers; tests control it here.
const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "yw_session" && cookie.value ? { value: cookie.value } : undefined) }),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));

// The AI is mocked: these tests cover auth, validation, privacy and error mapping, not Gemini.
const generateJson = vi.hoisted(() => vi.fn());
vi.mock("@/lib/gemini", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/gemini")>()), generateJson }));

const { POST: analyze } = await import("@/app/api/analyze/route");
const { POST: chat } = await import("@/app/api/chat/route");
const { POST: story } = await import("@/app/api/story/route");
const { POST: plan } = await import("@/app/api/plan/route");
const { POST: extract } = await import("@/app/api/extract/route");
const { POST: login } = await import("@/app/api/login/route");
const { POST: logout } = await import("@/app/api/logout/route");
const mcp = await import("@/app/api/mcp/route");
const { GeminiError } = await import("@/lib/gemini");

const post = (body: unknown, raw = false) =>
  new Request("http://test/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ? (body as string) : JSON.stringify(body),
  });

describe("AI routes", () => {
  beforeEach(() => {
    resetRateLimits();
    generateJson.mockReset();
    cookie.value = createSession("demo@yearwise.app");
  });

  it("rejects requests without a valid session", async () => {
    cookie.value = undefined;
    expect((await analyze(post({ entries }))).status).toBe(401);
    cookie.value = "forged.token";
    expect((await analyze(post({ entries }))).status).toBe(401);
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("rejects invalid JSON and invalid input before calling the AI", async () => {
    expect((await analyze(post("{oops", true))).status).toBe(400);
    const res = await analyze(post({ entries: [] }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/at least one record/);
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("returns a normalized analysis with invented evidence removed", async () => {
    generateJson.mockResolvedValueOnce({ headline: "H", patterns: [{ title: "P", evidence: ["E1", "E77"], confidence: "strong" }] });
    const res = await analyze(post({ entries, mode: "personal", lang: "en" }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.analysis.patterns[0]).toMatchObject({ evidence: ["E1"], confidence: "moderate" });
  });

  it("answers chat questions with only real citations", async () => {
    generateJson.mockResolvedValueOnce({ verdict: "answer", answer: "February (E2).", evidence: ["E2", "E50"], confidence: "moderate" });
    const res = await chat(post({ entries, analysis, question: "Which month drained me?" }));
    expect((await res.json()).reply).toMatchObject({ verdict: "answer", evidence: ["E2"] });
  });

  it("never sends private records or private words to the AI when writing the story", async () => {
    generateJson.mockResolvedValueOnce({ title: "Year with Priya (E1)", paragraphs: ["Ran a lot with Priya."], highlights: [] });
    const res = await story(post({ entries, analysis, tone: "warm", privateWords: ["Priya"] }));
    const [system, user] = generateJson.mock.calls[0] as [string, string];
    expect(`${system}${user}`).not.toMatch(/therapy|Priya/i);
    const body = await res.json();
    expect(body.excluded).toBe(1);
    expect(JSON.stringify(body.story)).not.toMatch(/Priya|E1/);
  });

  it("keeps the profile out of the story except a first name that is not a private word", async () => {
    generateJson.mockResolvedValue({ title: "t", paragraphs: ["p"], highlights: [] });
    const profile = "Name: Gaurav Karmakar\nGoals: crack a backend internship";
    const first = await story(post({ entries, analysis, profile }));
    expect(await first.json()).toMatchObject({ excluded: 1 });
    const [system, user] = generateJson.mock.calls[0] as [string, string];
    expect(system).toContain("Gaurav");
    expect(`${system}${user}`).not.toMatch(/Karmakar|internship/);
    await story(post({ entries, analysis, profile, privateWords: ["Gaurav"] }));
    expect((generateJson.mock.calls[1] as string[]).join("")).not.toContain("Gaurav");
  });

  it("builds a plan whose actions cite only real records", async () => {
    generateJson.mockResolvedValueOnce({
      intention: "Protect energy",
      quarters: [{ quarter: "Q1", focus: "Rest", actions: [{ action: "Run 3x a week", why: "It lifts mood", evidence: ["E1", "E9"] }] }],
      stopDoing: ["Late nights"],
      risks: ["Busy launches"],
    });
    const body = await (await plan(post({ entries, analysis, goals: "Run a half marathon" }))).json();
    expect(body.plan.quarters[0].actions[0].evidence).toEqual(["E1"]);
    expect((generateJson.mock.calls[0] as string[])[1]).toContain("Run a half marathon");
  });

  it("refuses to write a story when everything is private", async () => {
    const res = await story(post({ entries: entries.map((e) => ({ ...e, private: true })), analysis }));
    expect(res.status).toBe(400);
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("maps AI failures to clear HTTP errors", async () => {
    generateJson.mockRejectedValueOnce(new GeminiError("The AI quota is busy, please retry in a minute.", 429));
    const res = await analyze(post({ entries }));
    expect(res.status).toBe(429);
    expect((await res.json()).error).toMatch(/quota/);
  });

  it("hides unexpected errors from the client", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    generateJson.mockRejectedValueOnce(new Error("secret stack detail"));
    const res = await analyze(post({ entries }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });

  it("rate limits each user", async () => {
    generateJson.mockResolvedValue({});
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await analyze(post({ entries }))).status);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe("extract route", () => {
  const file = { fileName: "PhonePe.pdf", mimeType: "application/pdf", data: "JVBERi0=", category: "finance" };

  beforeEach(() => {
    resetRateLimits();
    generateJson.mockReset();
    cookie.value = createSession("demo@yearwise.app");
  });

  it("requires a session", async () => {
    cookie.value = undefined;
    expect((await extract(post(file))).status).toBe(401);
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("rejects unsupported file types and oversized files", async () => {
    const badType = await extract(post({ ...file, mimeType: "text/html" }));
    expect(badType.status).toBe(400);
    expect((await badType.json()).error).toMatch(/PDF/);
    const tooBig = await extract(post({ ...file, data: "A".repeat(4_000_004) }));
    expect(tooBig.status).toBe(400);
    expect((await tooBig.json()).error).toMatch(/too large/);
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("returns validated rows read from the file", async () => {
    generateJson.mockResolvedValueOnce({
      rows: [{ date: "2026-03-12", text: "Paid to SWIGGY DEBIT ₹450", category: "finance" }],
      note: "",
    });
    const res = await extract(post(file));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      rows: [{ date: "2026-03-12", text: "Paid to SWIGGY DEBIT ₹450", category: "finance" }],
      note: "",
    });
    expect((generateJson.mock.calls[0] as unknown[])[3]).toEqual([{ mimeType: "application/pdf", data: "JVBERi0=" }]);
  });

  it("reads a batch of photos in one call and rejects bad batches", async () => {
    generateJson.mockResolvedValueOnce({ rows: [{ file: "2026-07-run.jpg", date: null, text: "Run by the lake" }], note: "" });
    const photo = (n: string) => ({ fileName: n, mimeType: "image/jpeg", data: "AA==" });
    const batch = { ...photo("2026-03-goa.jpg"), category: "photos", more: [photo("2026-07-run.jpg")] };
    const res = await extract(post(batch));
    expect(res.status).toBe(200);
    expect((await res.json()).rows).toEqual([{ date: "2026-07", text: "Run by the lake", category: "photos" }]);
    expect((generateJson.mock.calls[0] as unknown[])[3]).toHaveLength(2);

    const tooMany = await extract(post({ ...batch, more: Array.from({ length: 6 }, (_, i) => photo(`p${i}.jpg`)) }));
    expect(tooMany.status).toBe(400);
    const pdfInBatch = await extract(post({ ...batch, more: [{ ...photo("x.pdf"), mimeType: "application/pdf" }] }));
    expect(pdfInBatch.status).toBe(400);
    const tooBigTogether = await extract(
      post({ ...batch, data: "A".repeat(2_500_000), more: [{ ...photo("b.jpg"), data: "A".repeat(2_500_000) }] }),
    );
    expect(tooBigTogether.status).toBe(400);
    expect(generateJson).toHaveBeenCalledTimes(1);
  });
});

describe("login route", () => {
  beforeEach(() => resetRateLimits());

  it("sets an HTTP-only session cookie for the demo account", async () => {
    const res = await login(post({ email: "demo@yearwise.app", password: "Review2026!" }));
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${SESSION_COOKIE}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");
  });

  it("rejects wrong passwords and malformed bodies", async () => {
    expect((await login(post({ email: "demo@yearwise.app", password: "nope" }))).status).toBe(401);
    expect((await login(post("{", true))).status).toBe(401);
  });
});

describe("logout route", () => {
  it("clears the session cookie", async () => {
    const res = await logout();
    expect(res.headers.get("set-cookie")).toMatch(new RegExp(`${SESSION_COOKIE}=;`));
  });
});

describe("MCP endpoint", () => {
  const mcpRequest = (auth?: string) =>
    new Request("http://test/api/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });

  beforeEach(() => vi.stubEnv("MCP_TOKEN", "test-mcp-token"));

  it("rejects missing or wrong bearer tokens", async () => {
    expect((await mcp.POST(mcpRequest())).status).toBe(401);
    expect((await mcp.POST(mcpRequest("Bearer wrong"))).status).toBe(401);
  });

  it("is disabled when no token is configured", async () => {
    vi.stubEnv("MCP_TOKEN", "");
    expect((await mcp.POST(mcpRequest("Bearer "))).status).toBe(401);
  });
});
