# YearWise — honest, evidence-backed year in review

**Live demo:** https://promptwars-hello.vercel.app
**Demo login:** `demo@yearwise.app` / `Review2026!` (the login page has a "Fill demo credentials" button)

YearWise is a GenAI assistant that turns a person's or a team's year into an honest, insight-rich reflection. You bring whatever you have — journal notes, calendar exports, expense or activity CSVs, project logs, retrospectives — and Gemini finds the patterns, turning points and blind spots. Every insight is tied to specific evidence records, and the app says plainly when the evidence is thin.

## What's inside

- **macOS-style interface**: lock-screen login, menu bar, a window with traffic lights, a Finder-like sidebar and a magnifying Dock.
- **Dashboard** (Recharts): KPI tiles, an energy-vs-activity chart, insight-confidence donut, evidence sources, recurring themes and a turning-point timeline.
- **Year Wrapped**: Spotify-Wrapped-style story slides built only from public data.
- **English, हिंदी and Hinglish** output for every AI step, plus 🎤 voice questions (Web Speech API).
- **MCP server** at `/api/mcp`, so AI agents (Claude Desktop, Cursor and others) can use YearWise as tools.

## Connected workflow

1. **Your data** — upload `.txt/.md/.csv/.ics/.json` or paste notes. Each row/paragraph/event becomes an evidence record (`E1`, `E2`, …) with a date. Mark any record **Private**. Choose a personal or team review. "Load a sample year" fills realistic demo data.
2. **Insights** — headline, summary, monthly energy chart, patterns, turning points, blind spots and "what this review can't see". Each card shows a confidence badge and expandable source records.
3. **Ask & challenge** — ask anything ("Which months drained me most, and why?") by typing or by voice. Answers cite records. Challenge a conclusion and YearWise re-checks the evidence and returns one verdict: **revised** (apply the new insight), **kept** (with the evidence why) or **withdrawn** (remove it).
4. **Next-year plan** — a realistic quarter-by-quarter plan, each action tied to evidence, plus "stop doing" and "how this plan could fail".
5. **Shareable story + Wrapped** — a public year-in-review in the tone you pick (copy or download as .md), and animated Wrapped slides. Private records, whole private sources, hidden insights and a **private words** list are removed or masked **before** anything is sent to the model, and masked again on the way out.

## GenAI services used

- **Google Gemini API** (`gemini-3.5-flash-lite` with automatic fallback to other Gemini Flash models, via the Generative Language REST API in JSON mode) powers analysis, Q&A and challenge verdicts, planning and story writing, in English, Hindi or Hinglish. Prompts live in `src/lib/prompts.ts`; the shared service layer is `src/lib/service.ts`.
- **Model Context Protocol (MCP)**: `/api/mcp` is a remote MCP server (Streamable HTTP) built with the open-source [`mcp-handler`](https://github.com/vercel/mcp-handler) and `@modelcontextprotocol/server`. Tools: `parse_records`, `analyze_year`, `ask_year` and `write_public_story`.

### Connect an AI agent over MCP

```json
{
  "yearwise": {
    "url": "https://promptwars-hello.vercel.app/api/mcp",
    "headers": { "Authorization": "Bearer yearwise-mcp-demo-2026" }
  }
}
```

This demo token is public and rate limited for reviewers.

## Open-source building blocks

Next.js, React, Tailwind CSS, Recharts (charts), mcp-handler and the MCP TypeScript SDK (agent tools), Zod (tool schemas) and Vitest (tests).

## Honesty, privacy and security by design

- Model output is never trusted blindly (`src/lib/normalize.ts`): invented evidence IDs are dropped, insights with 0–1 real citations are downgraded to "thin"/"moderate" and get a caveat, and evidence IDs are scrubbed from the public story.
- Privacy is enforced in code, not by prompt (`src/lib/privacy.ts`): private records never reach the model when writing the story.
- Prompt-injection defence: records are framed as data and the model is told to ignore instructions inside them.
- Signed, HTTP-only session cookies (HMAC-SHA256, timing-safe compare), all AI routes require login, per-user rate limiting, input size limits, security headers, API key only on the server.
- Your data stays in your browser (localStorage); the server stores nothing.

## Accessibility

Skip link, labelled form fields, `aria-live` status updates, `role="alert"` errors, focus moved to each step heading, visible focus rings, keyboard-only operable, the chart has a text equivalent, reduced-motion support and high-contrast dark theme.

## Run locally

```bash
npm install
cp .env.example .env.local   # add your GEMINI_API_KEY
npm run dev
npm test                     # 30 unit tests (parsing, privacy, redaction, verdicts, dashboard, Wrapped, auth)
```

Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Recharts, mcp-handler, Vitest. Deployed on Vercel.
