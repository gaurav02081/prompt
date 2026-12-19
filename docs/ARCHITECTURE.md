# YearWise architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Step components] --> Hook[useWorkspace]
    Hook --> Reducer[workspaceReducer: pure]
    Hook --> LS[(localStorage)]
  end
  Hook -- JSON over HTTPS --> Route
  subgraph Server [Next.js route handlers]
    Route[protectedRoute] --> Auth[HMAC session]
    Route --> RL[Rate limiter]
    Route --> Zod[Zod schema]
    Route --> Service[service.ts]
    MCP[/api/mcp: bearer token/] --> Service
    Service --> Privacy[privacy.ts redaction]
    Service --> Prompts[prompts.ts]
    Service --> Gemini[gemini.ts]
    Gemini --> Cache[(LRU cache)]
    Service --> Normalize[normalize.ts]
  end
  Gemini -- generateContent --> G[(Google Gemini API)]
```

## Request lifecycle (`POST /api/analyze|chat|plan|story`)

1. **Authenticate:** verify the `yw_session` HMAC-SHA256 cookie (`lib/auth.ts`), or return 401.
2. **Rate limit:** 20 requests per user per minute (`lib/rateLimit.ts`), or return 429.
3. **Validate:** the Zod schema (`lib/schemas.ts`) caps sizes, checks record IDs and re-normalizes any analysis sent back from the browser, or returns 400 with one readable message.
4. **Redact (story only):** private records, insights that depend on them and private words are removed **before** the prompt is built.
5. **Prompt:** user content is wrapped in `<untrusted_records>` / `<user_question>` blocks, and delimiter look-alikes are neutralized.
6. **Generate:** Gemini in JSON mode, with a 25 s timeout. Unreadable JSON is retried on the same model; overload or 404 moves to the next model. Results are cached by request hash.
7. **Normalize:** model output is treated as untrusted. Invented IDs are dropped, confidence is capped by evidence count, verdicts are validated, and IDs are scrubbed from the public story.
8. **Respond:** known errors map to clear HTTP statuses; unexpected ones are logged and hidden from the client.

## Key decisions

| Decision | Why | Trade-off |
| --- | --- | --- |
| No database; state in `localStorage` | Personal data never rests on our server | No cross-device sync |
| One `protectedRoute(schema, handler)` | Cross-cutting concerns live in one tested place | Every route has to fit the JSON-in, JSON-out shape |
| Pure reducer for client state | Rules such as "editing an insight invalidates the plan" are unit-tested without React | Slightly more ceremony than `useState` |
| Model fallback chain (flash-lite first) | The cheapest capable model serves most requests; the app keeps working when one model is overloaded | Output style can vary slightly between models |
| In-memory cache and rate limiter | No extra infrastructure on the Vercel Hobby plan | Per instance; would move to Redis at scale |
| Lazy-load Recharts and Wrapped | Smaller first load for the sign-in and data screens | One extra request when they first open |
| MCP server over the same service layer | AI agents get the same honesty and privacy guarantees as the web UI | A bearer token instead of OAuth (demo scope) |

## Module map

| Layer | Files |
| --- | --- |
| Routes | `src/app/api/*/route.ts` (each 5–10 lines) |
| Cross-cutting | `lib/api.ts`, `lib/auth.ts`, `lib/rateLimit.ts`, `lib/schemas.ts` |
| Domain | `lib/service.ts`, `lib/prompts.ts`, `lib/normalize.ts`, `lib/privacy.ts`, `lib/parse.ts` |
| Infrastructure | `lib/gemini.ts`, `lib/cache.ts` |
| Client state | `lib/workspace.ts`, `components/workspace/useWorkspace.ts`, `lib/client.ts` |
| Presentation | `components/steps/*`, `components/workspace/*`, `Dashboard.tsx`, `Wrapped.tsx` |
| Pure view models | `lib/dashboard.ts`, `lib/wrapped.ts`, `lib/storyExport.ts` |
