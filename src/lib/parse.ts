import { detectCategory, extractAmount, extractMinutes, type Category } from "./categories";
import { spreadSample } from "./chatImport";
import { appName, payee, rawDrafts, type Draft } from "./parsers";
import { isPrivateByDefault } from "./privacy";
import { rollupFinance } from "./rollup";
import type { Entry, SourceDoc } from "./types";

export { MAX_ENTRY_CHARS, extractDate, parseCsv, type Draft } from "./parsers";

export const MAX_ENTRIES = 400;

/** Text detection, then structured columns as a tie-breaker (an amount means money, app + minutes means screen time). */
function detectFromFields(draft: Draft): Category {
  const detected = detectCategory(draft.source, draft.text);
  if (detected !== "journal") return detected;
  if (draft.amount !== undefined && draft.amount !== null) return "finance";
  if (draft.minutes !== undefined && draft.minutes !== null && draft.label) return "screenTime";
  return detected;
}

/** Fills category, amount, minutes and label from the slot, the record text and any structured fields. */
function enrich(draft: Draft, slot?: Category): Draft {
  const category = draft.category ?? (slot && slot !== "journal" ? slot : detectFromFields(draft));
  const out: Draft = { ...draft, category };
  if ((out.amount ?? null) === null && category === "finance") out.amount = extractAmount(draft.text);
  if ((out.minutes ?? null) === null && (category === "screenTime" || category === "calendar" || category === "productivity"))
    out.minutes = extractMinutes(draft.text);
  if (!out.label) out.label = category === "finance" ? payee(draft.text) : category === "screenTime" ? appName(draft.text) : null;
  for (const key of ["amount", "minutes", "label"] as const) if ((out[key] ?? null) === null) delete out[key];
  return out;
}

/**
 * Turns one uploaded or pasted document into evidence drafts. Each draft gets a category: the
 * upload slot the user chose (unless it is the catch-all "journal"), else one detected from the
 * source name and text. Money, minutes and merchant / app labels are filled where present.
 */
export function parseDocument(name: string, content: string, category?: Category): Draft[] {
  const trimmed = content.trim();
  if (!trimmed) return [];
  // Large statements are summarised per merchant and month, so ₹ totals stay exact under the evidence cap.
  return rollupFinance(rawDrafts(name, trimmed).map((d) => enrich(d, category)));
}

/**
 * Splits MAX_ENTRIES fairly: small sources keep everything and the rest is shared evenly among the
 * big ones, so one huge export cannot crowd out the others. Returns the quota per source.
 */
export function fairShares(sizes: number[], max = MAX_ENTRIES): number[] {
  const shares = sizes.map(() => 0);
  let remaining = max;
  const order = sizes.map((size, i) => ({ size, i })).sort((a, b) => a.size - b.size);
  order.forEach(({ size, i }, k) => {
    const share = Math.min(size, Math.floor(remaining / (order.length - k)));
    shares[i] = share;
    remaining -= share;
  });
  return shares;
}

/**
 * Assigns stable evidence IDs (E1, E2 …), capped fairly at MAX_ENTRIES. Privacy:
 * - IDs in `privateIds` are private (the user marked them);
 * - records in DEFAULT_PRIVATE_CATEGORIES (AI chats, photos) are private by default,
 *   unless their ID is in `publicIds` (the user explicitly un-marked them).
 */
export function buildEntries(docs: SourceDoc[], privateIds: Set<string> = new Set(), publicIds: Set<string> = new Set()): Entry[] {
  const perDoc = docs.map((d) => parseDocument(d.name, d.content, d.category));
  const shares = fairShares(perDoc.map((list) => list.length));
  const drafts = perDoc.flatMap((list, i) => spreadSample(list, shares[i]));
  return drafts.map((d, i) => {
    const id = `E${i + 1}`;
    const byDefault = isPrivateByDefault(d.category) && !publicIds.has(id);
    return { ...d, id, private: privateIds.has(id) || byDefault };
  });
}
