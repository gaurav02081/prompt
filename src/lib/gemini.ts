import "server-only";
import { LruCache, hashKey } from "./cache";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODELS = ["gemini-3.5-flash", "gemini-flash-lite-latest", "gemini-flash-latest"];
const REQUEST_TIMEOUT_MS = 25_000;
/** Reading a PDF or screenshot takes longer than a text-only call. */
const FILE_TIMEOUT_MS = 45_000;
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

/** A file sent inline with the prompt (base64), e.g. a PhonePe statement PDF or a screen-time screenshot. */
export interface InlineFile {
  mimeType: string;
  data: string;
}

interface CallInput {
  system: string;
  user: string;
  temperature: number;
  files: InlineFile[];
}

async function callModel(model: string, key: string, { system, user, temperature, files }: CallInput): Promise<CallResult> {
  let res: Response;
  try {
    res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [
          {
            role: "user",
            parts: [...files.map(({ mimeType, data }) => ({ inlineData: { mimeType, data } })), { text: user }],
          },
        ],
        generationConfig: {
          temperature,
          responseMimeType: "application/json",
          maxOutputTokens: files.length > 0 ? MAX_OUTPUT_TOKENS * 2 : MAX_OUTPUT_TOKENS,
        },
      }),
      signal: AbortSignal.timeout(files.length > 0 ? FILE_TIMEOUT_MS : REQUEST_TIMEOUT_MS),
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
 * Optional `files` are sent as inline parts before the text (multimodal extraction).
 */
export async function generateJson(system: string, user: string, temperature = 0.4, files: InlineFile[] = []): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is not configured on the server", 500);

  // Files are hashed separately so the cache key stays small even for a multi-megabyte PDF.
  const cacheKey = hashKey(
    system,
    user,
    temperature,
    files.map((f) => hashKey(f.mimeType, f.data)),
  );
  const cached = responseCache.get(cacheKey);
  if (cached !== undefined) return cached;

  let lastError = new GeminiError("AI request failed");
  for (const model of geminiModels()) {
    for (let attempt = 0; attempt < ATTEMPTS_PER_MODEL; attempt++) {
      const result = await callModel(model, key, { system, user, temperature, files });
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
