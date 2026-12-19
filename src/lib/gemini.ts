import "server-only";
import { LruCache, hashKey } from "./cache";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODELS = ["gemini-3.5-flash", "gemini-flash-lite-latest", "gemini-flash-latest"];
const REQUEST_TIMEOUT_MS = 25_000;
const MAX_OUTPUT_TOKENS = 4096;
const ATTEMPTS_PER_MODEL = 2;
/** Statuses that mean "this model is busy or unavailable": move on to the next model. */
const TRY_NEXT_MODEL = new Set([404, 429, 500, 503]);

export class GeminiError extends Error {
  constructor(
    message: string,
    public readonly status = 502,
  ) {
    super(message);
    this.name = "GeminiError";
  }
}

/** Primary model first, then fallbacks used when a model is overloaded or unavailable. */
export function geminiModels(): string[] {
  return [...new Set([process.env.GEMINI_MODEL || DEFAULT_MODEL, ...FALLBACK_MODELS])];
}

interface GeminiResponse {
  error?: { message?: string };
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

/**
 * Outcome of one HTTP call. On failure, `then` says what to do next:
 * retry the same model, move to the next model, or give up.
 */
type CallResult = { ok: true; value: unknown } | { ok: false; error: GeminiError; then: "retry" | "nextModel" | "fail" };

/** Parses model text as JSON, tolerating a ```json fence. Returns undefined when unparsable. */
export function parseModelJson(text: string): unknown {
  try {
    return JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return undefined;
  }
}

async function callModel(model: string, key: string, system: string, user: string, temperature: number): Promise<CallResult> {
  let res: Response;
  try {
    res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature, responseMimeType: "application/json", maxOutputTokens: MAX_OUTPUT_TOKENS },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, error: new GeminiError("The AI took too long to respond, please retry.", 504), then: "nextModel" };
  }

  const data = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok) {
    const error =
      res.status === 429
        ? new GeminiError("The AI quota is busy, please retry in a minute.", 429)
        : new GeminiError(data.error?.message ?? "AI request failed", 502);
    return { ok: false, error, then: TRY_NEXT_MODEL.has(res.status) ? "nextModel" : "fail" };
  }

  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  const value = parseModelJson(text);
  if (value === undefined)
    return { ok: false, error: new GeminiError("The AI returned an unreadable answer, please retry."), then: "retry" };
  return { ok: true, value };
}

const responseCache = new LruCache<unknown>(100, 10 * 60_000);

/**
 * Calls Gemini in JSON mode. Resilience: each model gets up to two attempts (retrying unreadable
 * JSON), then the next model in `geminiModels()` is tried. Identical requests are served from cache.
 */
export async function generateJson(system: string, user: string, temperature = 0.4): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is not configured on the server", 500);

  const cacheKey = hashKey(system, user, temperature);
  const cached = responseCache.get(cacheKey);
  if (cached !== undefined) return cached;

  let lastError = new GeminiError("AI request failed");
  for (const model of geminiModels()) {
    for (let attempt = 0; attempt < ATTEMPTS_PER_MODEL; attempt++) {
      const result = await callModel(model, key, system, user, temperature);
      if (result.ok) {
        responseCache.set(cacheKey, result.value);
        return result.value;
      }
      lastError = result.error;
      if (result.then === "fail") throw lastError;
      if (result.then === "nextModel") break;
    }
  }
  throw lastError;
}
