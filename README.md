# YearWise — honest, evidence-backed year in review

**Live demo:** https://promptwars-hello.vercel.app
**Demo login:** `demo@yearwise.app` / `Review2026!` (the login page has a "Fill demo credentials" button)

YearWise is a GenAI assistant that turns a person's or a team's year into an honest, insight-rich reflection. You bring whatever you have — journal notes, calendar exports, expense or activity CSVs, project logs, retrospectives — and Gemini finds the patterns, turning points and blind spots. Every insight is tied to specific evidence records, and the app says plainly when the evidence is thin.

## Connected workflow

1. **Your data** — upload `.txt/.md/.csv/.ics/.json` or paste notes. Each row/paragraph/event becomes an evidence record (`E1`, `E2`, …) with a date. Mark any record **Private**. Choose a personal or team review. "Load a sample year" fills realistic demo data.
2. **Insights** — headline, summary, monthly energy chart, patterns, turning points, blind spots and "what this review can't see". Each card shows a confidence badge and expandable source records.
3. **Ask & challenge** — ask anything ("Which months drained me most, and why?"). Answers cite records. Push back on a conclusion and YearWise either defends it with evidence or proposes a revision you can apply to your insights.
4. **Next-year plan** — a realistic quarter-by-quarter plan, each action tied to evidence, plus "stop doing" and "how this plan could fail".
5. **Shareable story** — a public year-in-review in the tone you pick. Private records and insights that use them are removed **before** anything is sent to the model.

## GenAI services used

- **Google Gemini API** (`gemini-3.5-flash-lite`, via the Generative Language REST API, JSON output mode) powers analysis, Q&A with revisions, planning and story writing. Prompts live in `src/lib/prompts.ts`.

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
npm test                     # 20 unit tests (parsing, privacy, honesty guards, auth)
```

Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Vitest. Deployed on Vercel.
