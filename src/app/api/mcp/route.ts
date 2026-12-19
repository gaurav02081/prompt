import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { safeEqual } from "@/lib/auth";
import { rateLimited } from "@/lib/rateLimit";
import { buildEntries } from "@/lib/parse";
import { cleanPrivateWords } from "@/lib/privacy";
import { analyzeYear, askYear, writeStory } from "@/lib/service";
import type { Analysis, Entry } from "@/lib/types";

export const maxDuration = 120;

/**
 * YearWise as a remote MCP server (Streamable HTTP), so AI agents such as Claude Desktop or Cursor
 * can run the same honest, evidence-backed analysis. Protected by a bearer token (MCP_TOKEN).
 */

const files = z
  .array(z.object({ name: z.string().max(120), content: z.string().max(200_000) }))
  .min(1)
  .max(10)
  .describe("Source documents: journal .txt/.md, calendar .ics, expense/activity .csv or project-log .json");
const language = z.enum(["en", "hi", "hinglish"]).default("en");
const mode = z.enum(["personal", "team"]).default("personal");
const profile = z
  .string()
  .max(2000)
  .default("")
  .describe("Optional 'About me' self-description (name, role, goals). Context only, never evidence.");

function toEntries(docs: { name: string; content: string }[], privateIds: string[] = []): Entry[] {
  return buildEntries(docs, new Set(privateIds.map((id) => id.toUpperCase())));
}

const json = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] });

const EMPTY: Analysis = { headline: "", summary: "", months: [], patterns: [], turningPoints: [], blindSpots: [], dataGaps: [] };

const mcp = createMcpHandler(
  (server) => {
    server.registerTool(
      "parse_records",
      {
        title: "Parse year records",
        description: "Turn raw documents into dated evidence records with IDs (E1, E2 ...). No AI call.",
        inputSchema: z.object({ files }),
      },
      async ({ files: docs }) => json(toEntries(docs)),
    );

    server.registerTool(
      "analyze_year",
      {
        title: "Analyze a year",
        description:
          "Find patterns, turning points, blind spots and monthly energy. Every insight cites record IDs and a confidence level; thin evidence is flagged.",
        inputSchema: z.object({ files, mode, language, profile }),
      },
      async ({ files: docs, mode: m, language: lang, profile: me }) => json(await analyzeYear(toEntries(docs), m, lang, me)),
    );

    server.registerTool(
      "ask_year",
      {
        title: "Ask about a year",
        description: "Answer a question such as 'Which months drained me most, and why?' with cited evidence.",
        inputSchema: z.object({ files, question: z.string().min(3).max(1000), mode, language, profile }),
      },
      async ({ files: docs, question, mode: m, language: lang, profile: me }) =>
        json(await askYear(toEntries(docs), EMPTY, [], question, m, lang, me)),
    );

    server.registerTool(
      "write_public_story",
      {
        title: "Write a shareable story",
        description: "Write a public year-in-review. Private record IDs and private words are removed in code before the AI sees anything.",
        inputSchema: z.object({
          files,
          private_record_ids: z
            .array(z.string().regex(/^E\d+$/i))
            .max(400)
            .default([]),
          private_words: z.array(z.string().max(60)).max(50).default([]),
          tone: z.string().max(60).default("warm and reflective"),
          mode,
          language,
          profile,
        }),
      },
      async ({ files: docs, private_record_ids, private_words, tone, mode: m, language: lang, profile: me }) => {
        const entries = toEntries(docs, private_record_ids);
        const analysis = await analyzeYear(entries, m, lang, me);
        return json(await writeStory(entries, analysis, tone, cleanPrivateWords(private_words), m, lang, me));
      },
    );
  },
  { serverInfo: { name: "yearwise", version: "1.0.0" } },
);

async function handler(req: Request): Promise<Response> {
  const token = process.env.MCP_TOKEN;
  const auth = req.headers.get("authorization") ?? "";
  if (!token || !safeEqual(auth, `Bearer ${token}`)) {
    return Response.json(
      { error: "Unauthorized: send Authorization: Bearer <MCP_TOKEN>" },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } },
    );
  }
  if (rateLimited("mcp")) return Response.json({ error: "Too many requests" }, { status: 429 });
  return mcp(req);
}

export { handler as GET, handler as POST, handler as DELETE };
