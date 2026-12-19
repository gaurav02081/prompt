import "server-only";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

export class GeminiError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

/** Primary model first, then fallbacks used when a model is overloaded or unavailable. */
export function geminiModels(): string[] {
  const primary = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  return [...new Set([primary, "gemini-3.5-flash", "gemini-flash-lite-latest", "gemini-flash-latest"])];
}

const RETRYABLE = new Set([404, 429, 500, 503]);

/**
 * Calls Gemini with a system instruction and asks for JSON output.
 * Retries once if the model returns unparsable JSON.
 */
export async function generateJson(system: string, user: string, temperature = 0.4): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is not configured on the server", 500);

  let lastError = new GeminiError("AI request failed");
  for (const model of geminiModels()) {
   for (let attempt = 0; attempt < 2; attempt++) {
    let res: Response;
    try {
     res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature, responseMimeType: "application/json", maxOutputTokens: 4096 },
      }),
      signal: AbortSignal.timeout(25_000),
     });
    } catch {
      lastError = new GeminiError("The AI took too long to respond, please retry.", 504);
      break; // timed out: try the next model
    }
    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    if (!res.ok) {
      const status = res.status === 429 ? 429 : 502;
      lastError = new GeminiError(status === 429 ? "The AI quota is busy, please retry in a minute." : data.error?.message ?? "AI request failed", status);
      if (RETRYABLE.has(res.status)) break; // try the next model
      throw lastError;
    }
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    try {
      return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch {
      lastError = new GeminiError("The AI returned an unreadable answer, please retry.");
    }
   }
  }
  throw lastError;
}
