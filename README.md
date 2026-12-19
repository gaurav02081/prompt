# YearWise — honest, evidence-backed year in review

**Live demo:** https://promptwars-hello.vercel.app
**Demo login:** `demo@yearwise.app` / `Review2026!` (the login page has a "Fill demo credentials" button)

YearWise is a GenAI assistant that turns a person's or a team's year into an honest, insight-rich reflection. You bring whatever you have — journal notes, calendar exports, expense or activity CSVs, project logs, retrospectives — and Gemini finds the patterns, turning points and blind spots. Every insight is tied to specific evidence records, and the app says plainly when the evidence is thin.

## The problem and who it is for

End-of-year reflection is either flattering and generic, or hours of re-reading notes. YearWise is built for a person (or a team lead) who wants an honest answer to "what actually happened this year, and what should change?", with proof for every claim and no risk of oversharing. Persona, requirements traceability and non-goals are in [`docs/PRD.md`](docs/PRD.md). Architecture, the request lifecycle and design trade-offs are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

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
- Signed, HTTP-only session cookies (HMAC-SHA256, timing-safe compare), all AI routes require login, per-user and per-IP login rate limiting, Zod-validated and size-capped input, constant-time MCP token check, security headers (CSP `frame-ancestors`, HSTS, nosniff, COOP, Permissions-Policy), API key only on the server and sent in a header, never in a URL.
- Your data stays in your browser (localStorage); the server stores nothing.

## Accessibility

Accessibility is tested automatically. axe-core runs against the rendered screens in CI, and the jsx-a11y lint rules are errors.


Skip link, labelled form fields, `aria-live` status updates, `role="alert"` errors, focus moved to each step heading, visible focus rings, keyboard-only operable, the chart has a text equivalent, reduced-motion support and high-contrast dark theme.

## Architecture

```
src/
  app/api/{analyze,chat,plan,story}  thin route handlers: protectedRoute(schema, handler)
  app/api/mcp                        MCP server exposing the same service functions as tools
  lib/
    schemas.ts     Zod request schemas: every field validated and size-capped at the edge
    api.ts         protectedRoute(): session → rate limit → JSON → schema → handler → error mapping
    service.ts     analyzeYear / askYear / planYear / writeStory (shared by web routes and MCP)
    gemini.ts      Gemini REST client: JSON mode, timeout, per-model retry, model fallback chain, LRU cache
    prompts.ts     all prompts and the shared honesty rules
    normalize.ts   never trust the model: invented IDs dropped, confidence downgraded, verdicts validated
    privacy.ts     redaction of private records, hidden insights and private words
    workspace.ts   pure reducer for all client state (unit-tested without React)
    wrapped.ts, dashboard.ts, storyExport.ts, parse.ts   pure, tested helpers
  components/
    Workspace.tsx              layout + navigation only
    workspace/useWorkspace.ts  state, persistence and AI calls
    steps/                     one component per workflow step
```

Design choices:

- **One pipeline per request.** Auth, rate limiting, validation and error mapping live in `protectedRoute`, so each route is a few lines of typed business logic.
- **Model output is untrusted input.** It is normalized in code (`normalize.ts`) before it reaches the UI.
- **Pure core, thin shell.** State transitions, slide building, stats and export are pure functions with tests. React components only render.

## Efficiency

- Identical AI requests are served from an in-memory LRU cache (10 min TTL), so a repeat click costs no tokens.
- Gemini calls time out after 25 s. Overloaded models fall through to the next model instead of failing.
- Recharts (the dashboard) and the Wrapped player are lazy-loaded with `next/dynamic`, so they are not in the initial bundle.
- localStorage writes are debounced. Derived values (stats, lookups, filters) are memoized.
- Prompts send compact one-line records and only the analysis fields each step needs.

## Quality and testing

```bash
npm run check          # typecheck + lint + format check + tests
npm run test:coverage  # 100+ tests, ~90% line coverage of lib/ and API routes
npm run audit          # npm audit of production dependencies
```

There are three layers of tests. **Smoke and accessibility tests** (`tests/a11y.test.tsx`) render the real sign-in screen and workspace in jsdom, drive the load → analyse → insights flow, and run **axe-core** on every screen. **Security tests** (`tests/security.test.ts`) cover prompt-injection delimiters, scrypt password hashing, input limits and headers. **Unit and route tests** cover the API routes end to end with Gemini mocked: auth, validation, privacy guarantees, error mapping and rate limits. They also cover the Gemini client (fallback, retry, cache, timeout, key never in the URL), the MCP auth, the state reducer, request schemas, parsing, redaction, verdict normalization, the dashboard and Wrapped privacy. GitHub Actions runs `npm audit`, `typecheck`, `lint` (including jsx-a11y rules as errors), `format:check`, `test:coverage` and `build` on every push. Dependabot keeps dependencies patched.

## Limitations

- Insights are only as good as the records provided. Sparse data produces "thin" insights by design, and the app says so.
- The model can still misread a record. Every claim links to its source records so the user can check and challenge it.
- Rate limiting and caching live in memory on each serverless instance. At scale they would move to a shared store such as Redis.
- Voice input depends on the browser's Web Speech API (Chrome, Edge, Safari).
- This is not medical, legal or financial advice.

## Run locally

```bash
npm install
cp .env.example .env.local   # add your GEMINI_API_KEY
npm run dev
npm run check                # typecheck, lint, format check and 82 tests
```

Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Recharts, mcp-handler, Vitest. Deployed on Vercel.
