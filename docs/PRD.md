# YearWise: product requirements

## Problem

People and teams end the year with scattered evidence (journals, calendars, expense CSVs, project logs, retros) and no honest way to make sense of it. Generic "year in review" tools flatter, invent patterns and leak private details into anything shared.

## Personas

| Persona | Brings | Needs |
| --- | --- | --- |
| **Asha, product engineer** | Journal notes, calendar export, spending CSV | To learn which months drained her and why, and a plan she will actually keep |
| **Team lead** | Sprint retros, project logs | An honest team retrospective for the year and a shareable summary for stakeholders |

**Before YearWise:** hours of re-reading notes, conclusions based on memory and mood, and a LinkedIn post that overshares.
**After YearWise:** in about two minutes, cited insights she can challenge, a realistic quarterly plan, and a public story with private material removed in code.

## Requirements → implementation

| # | Requirement (from the problem statement) | Where it is met | Verified by |
| --- | --- | --- | --- |
| R1 | Accept whatever the user brings | `lib/parse.ts` (txt, md, csv, ics, json, paste) | `tests/parse.test.ts` |
| R2 | GenAI is the engine | `lib/service.ts` → `lib/gemini.ts` (Gemini, JSON mode) | `tests/routes.test.ts`, `tests/gemini.test.ts` |
| R3 | Patterns, turning points, blind spots | `analyzePrompt` + `InsightsStep` | `tests/a11y.test.tsx` smoke flow |
| R4 | Tie every insight to evidence | Record IDs (`E1`…) and `normalize.ts` dropping invented IDs | `tests/normalize.test.ts`, `tests/routes.test.ts` |
| R5 | Admit when evidence is thin | Confidence capped by citation count, "What this review can't see" | `tests/normalize.test.ts` |
| R6 | Ask anything | `/api/chat`, voice input, suggested questions | `tests/routes.test.ts` |
| R7 | Challenge and reshape conclusions | Verdicts revised, kept or withdrawn, applied through the reducer | `tests/workspace.test.ts`, `tests/features.test.ts` |
| R8 | Realistic plan for the year ahead | `/api/plan`: quarterly actions with evidence, "stop doing", "how this could fail" | `tests/routes.test.ts` |
| R9 | Shareable story without private items | `privacy.ts` redaction **before** the model call, plus output scrub | `tests/routes.test.ts`, `tests/privacy.test.ts` |
| R10 | Accessible to everyone | Semantic landmarks, focus management, live regions, axe checks | `tests/a11y.test.tsx` |

## Non-goals

- Server-side storage of user data: everything stays in the browser.
- Medical, legal or financial advice.
- Multi-user accounts: the demo uses one reviewer account.

## Success criteria

- Every insight shown has at least one real record ID, or is visibly marked "thin" with a caveat.
- No private record or private word appears in any AI request for the story, or in its output.
- The whole flow is usable with the keyboard alone and has no axe violations.
