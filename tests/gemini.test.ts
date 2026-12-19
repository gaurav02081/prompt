import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeminiError, generateJson, geminiModels, parseModelJson } from "@/lib/gemini";

const ok = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
const fail = (status: number, message = "boom") => new Response(JSON.stringify({ error: { message } }), { status });

describe("gemini client", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "");
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("parses JSON, including fenced JSON", () => {
    expect(parseModelJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseModelJson("not json")).toBeUndefined();
  });

  it("lists the primary model first without duplicates", () => {
    vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash");
    const models = geminiModels();
    expect(models[0]).toBe("gemini-3.5-flash");
    expect(new Set(models).size).toBe(models.length);
  });

  it("sends the key in a header, never in the URL", async () => {
    fetchMock.mockResolvedValueOnce(ok('{"x":1}'));
    await expect(generateJson("sys-a", "user-a")).resolves.toEqual({ x: 1 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).not.toContain("test-key");
    expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
  });

  it("serves an identical request from cache without a second API call", async () => {
    fetchMock.mockResolvedValueOnce(ok('{"cached":true}'));
    await generateJson("sys-cache", "same");
    await expect(generateJson("sys-cache", "same")).resolves.toEqual({ cached: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to the next model when one is overloaded", async () => {
    fetchMock.mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(ok('{"fallback":true}'));
    await expect(generateJson("sys-b", "user-b")).resolves.toEqual({ fallback: true });
    expect(String(fetchMock.mock.calls[1][0])).not.toBe(String(fetchMock.mock.calls[0][0]));
  });

  it("retries the same model once when the JSON is unreadable", async () => {
    fetchMock.mockResolvedValueOnce(ok("oops")).mockResolvedValueOnce(ok('{"retried":true}'));
    await expect(generateJson("sys-c", "user-c")).resolves.toEqual({ retried: true });
    expect(fetchMock.mock.calls[0][0]).toBe(fetchMock.mock.calls[1][0]);
  });

  it("fails fast on a non-retryable error", async () => {
    fetchMock.mockResolvedValueOnce(fail(400, "bad request"));
    await expect(generateJson("sys-d", "user-d")).rejects.toMatchObject({ status: 502, message: "bad request" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports a timeout when every model times out", async () => {
    fetchMock.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    await expect(generateJson("sys-e", "user-e")).rejects.toMatchObject({ status: 504 });
  });

  it("refuses to run without an API key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(generateJson("s", "u")).rejects.toBeInstanceOf(GeminiError);
  });

  it("sends inline files before the text and caches per file content", async () => {
    fetchMock.mockImplementation(async () => ok('{"rows":[]}'));
    await generateJson("sys-f", "user-f", 0.1, [{ mimeType: "application/pdf", data: "AAAA" }]);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.contents[0].parts).toEqual([{ inlineData: { mimeType: "application/pdf", data: "AAAA" } }, { text: "user-f" }]);
    await generateJson("sys-f", "user-f", 0.1, [{ mimeType: "application/pdf", data: "AAAA" }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await generateJson("sys-f", "user-f", 0.1, [{ mimeType: "application/pdf", data: "BBBB" }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
