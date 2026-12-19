import { extractMinutes, isCategory } from "./categories";
import { parseChatExport } from "./chatImport";
import type { Entry } from "./types";

/**
 * Format readers: CSV (incl. PhonePe and screen-time exports), ICS, ChatGPT/Claude JSON, generic JSON,
 * /api/extract rows and free text, each turning one document into evidence drafts. Pure functions;
 * parse.ts adds categories, privacy and IDs on top.
 */

export const MAX_ENTRY_CHARS = 600;

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

/** Extract the first recognisable date (ISO, D/M/Y or "Mar 14") as YYYY-MM-DD or YYYY-MM. */
export function extractDate(text: string, fallbackYear = new Date().getFullYear()): string | null {
  const iso = text.match(/\b(20\d{2})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?\b/);
  if (iso) {
    const [, y, m, d] = iso;
    const mm = m.padStart(2, "0");
    if (Number(mm) < 1 || Number(mm) > 12) return null;
    return d ? `${y}-${mm}-${d.padStart(2, "0")}` : `${y}-${mm}`;
  }
  const dmy = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})\b/);
  if (dmy) {
    const [, d, m, y] = dmy;
    if (Number(m) >= 1 && Number(m) <= 12) return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const named = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})?(?:,?\s*(20\d{2}))?/i);
  if (named) {
    const mm = MONTHS[named[1].toLowerCase()];
    const y = named[3] ?? String(fallbackYear);
    return named[2] ? `${y}-${mm}-${named[2].padStart(2, "0")}` : `${y}-${mm}`;
  }
  return null;
}

/** Minimal RFC-4180 CSV parser (handles quotes, escaped quotes and newlines in quotes). */
export function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

export function clip(text: string, max = MAX_ENTRY_CHARS): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export type Draft = Omit<Entry, "id" | "private">;

export const MAX_LABEL = 80;
const LABEL_KEY = /^(merchant|transaction details|paid to|payee|app|app name|application|description|name|title)$/i;
const AMOUNT_KEY = /^(amount|amt|amount \(inr\)|amount \(₹\)|value|debit|credit)$/i;
const MINUTES_KEY = /^(minutes|mins|usage|usage time|screen ?time|duration|time spent)$/i;

/** "Paid to SWIGGY" → "SWIGGY"; also strips "Received from". */
export function payee(text: string): string | null {
  const m = text.match(/\b(?:paid to|received from|sent to)\s+(.+?)(?=\s+(?:on|via|for|debit|credit|rs\.?|inr|upi)\b|[,;₹\n]|$)/i);
  return m ? clip(m[1], MAX_LABEL) : null;
}

/** "Instagram 3h 20m" / "YouTube: 45 min" → the app name. */
export function appName(text: string): string | null {
  const m = text.match(/^\s*([A-Za-z][\w .&'+-]{0,40}?)\s*[:\-–]?\s*\d{1,4}\s?(?:h|m)/i);
  return m ? clip(m[1], MAX_LABEL) : null;
}

const toNumber = (v: string): number | null => {
  const n = Number(v.replace(/[₹,\s]|rs\.?|inr/gi, ""));
  return v.trim() !== "" && Number.isFinite(n) ? n : null;
};

/** Reference numbers and masked card digits: noise for the reader, and nothing the AI needs to see. */
const NOISE_KEY = /^(transaction id|txn id|utr|utr no\.?|reference( no\.?)?|ref( no\.?)?|credit\/debit instrument|instrument)$/i;

function fromRecords(records: Record<string, string>[], source: string): Draft[] {
  return records.map((rec) => {
    const keys = Object.keys(rec);
    const dateKey = keys.find((k) => /date|day|when|start|time|month/i.test(k));
    const text = Object.entries(rec)
      .filter(([k, v]) => String(v ?? "").trim() !== "" && !NOISE_KEY.test(k.trim()))
      .map(([k, v]) => `${k}: ${v}`)
      .join("; ");
    const draft: Draft = { source, date: extractDate(dateKey ? String(rec[dateKey]) : text), text: clip(text) };

    const labelKey = keys.find((k) => LABEL_KEY.test(k.trim()) && rec[k]?.trim());
    if (labelKey) draft.label = payee(rec[labelKey]) ?? clip(rec[labelKey], MAX_LABEL);

    const typeKey = keys.find((k) => /^(type|dr\/cr|txn type|transaction type)$/i.test(k.trim()));
    const amountKey = keys.find((k) => AMOUNT_KEY.test(k.trim()) && toNumber(rec[k] ?? "") !== null);
    if (amountKey) {
      const value = Math.abs(toNumber(rec[amountKey])!);
      const kind = `${typeKey ? rec[typeKey] : ""} ${amountKey}`.toLowerCase();
      if (/\bcredit|\bcr\b|received|refund/.test(kind)) draft.amount = value;
      else if (/\bdebit|\bdr\b|paid|sent/.test(kind)) draft.amount = -value;
      else if (toNumber(rec[amountKey])! < 0) draft.amount = -value;
      else draft.amount = /\b(credit(?:ed)?|received from|refund|cashback|salary)\b/i.test(text) ? value : -value;
    }

    const minutesKey = keys.find((k) => MINUTES_KEY.test(k.trim()) && rec[k]?.trim());
    if (minutesKey) {
      const raw = rec[minutesKey];
      const minutes = /^\s*\d+(\.\d+)?\s*$/.test(raw) ? Number(raw) : extractMinutes(raw);
      if (minutes !== null && minutes >= 0) draft.minutes = Math.round(minutes);
    }
    return draft;
  });
}

/** Bank exports (e.g. PhonePe) put a title and period above the real header: it is the first row with 3+ named columns. */
function headerIndex(rows: string[][]): number {
  const i = rows.slice(0, 15).findIndex((r) => r.filter((c) => /[a-z]/i.test(c)).length >= 3);
  return Math.max(i, 0);
}

function fromCsv(content: string, source: string): Draft[] {
  const all = parseCsv(content);
  const [header, ...rows] = all.slice(headerIndex(all));
  if (!header) return [];
  const records = rows.map((r) => Object.fromEntries(header.map((h, i) => [h.trim() || `col${i + 1}`, r[i] ?? ""])));
  return fromRecords(records, source);
}

/** "20260512T090000Z" or "20260512" → epoch ms (time-zone ignored, which is fine for durations). */
function icsTime(value: string): number | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?/);
  if (!m || m[4] === undefined) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
}

function fromIcs(content: string, source: string): Draft[] {
  const unfolded = content.replace(/\r?\n[ \t]/g, "");
  return unfolded
    .split("BEGIN:VEVENT")
    .slice(1)
    .map((block) => {
      const get = (key: string) => block.match(new RegExp(`^${key}[^:]*:(.*)$`, "m"))?.[1]?.trim() ?? "";
      const start = get("DTSTART");
      const date = start ? `${start.slice(0, 4)}-${start.slice(4, 6)}-${start.slice(6, 8)}` : null;
      const text = [get("SUMMARY"), get("DESCRIPTION")].filter(Boolean).join(" — ").replace(/\\n/g, " ");
      const draft: Draft = { source, date, text: clip(`Calendar event: ${text || "(untitled)"}`), category: "calendar" };
      const [from, to] = [icsTime(start), icsTime(get("DTEND"))];
      if (from !== null && to !== null && to > from) draft.minutes = Math.min(100_000, Math.round((to - from) / 60_000));
      return draft;
    });
}

/** Rows produced by /api/extract (Gemini reading a screenshot or PDF), or null when `content` is something else. */
function fromExtracted(content: string, source: string): Draft[] | null {
  if (!content.startsWith("{") || !content.includes("yearwise-extract")) return null;
  try {
    const data = JSON.parse(content) as { kind?: unknown; rows?: unknown };
    if (data.kind !== "yearwise-extract" || !Array.isArray(data.rows)) return null;
    return data.rows
      .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null && typeof r.text === "string")
      .map((r) => ({
        source,
        date: typeof r.date === "string" ? extractDate(r.date) : null,
        text: clip(r.text as string),
        ...(isCategory(r.category) ? { category: r.category } : {}),
      }))
      .filter((d) => d.text.length > 1);
  } catch {
    return null;
  }
}

function fromJson(content: string, source: string): Draft[] {
  const chats = parseChatExport(content, source);
  if (chats) return chats;
  try {
    const data: unknown = JSON.parse(content);
    const list = Array.isArray(data) ? data : [data];
    return fromRecords(
      list
        .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
        .map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))),
      source,
    );
  } catch {
    return fromText(content, source);
  }
}

function fromText(content: string, source: string): Draft[] {
  // Split on blank lines, or on lines that start with a date / markdown heading.
  const blocks = content
    .split(
      /\n\s*\n|\n(?=\s*(?:#{1,6}\s|[-*]\s*)?(?:20\d{2}[-/.]\d{1,2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}))/i,
    )
    .map((b) => b.trim())
    .filter((b) => b.length > 2);
  return blocks.map((b) => ({ source, date: extractDate(b), text: clip(b) }));
}

/** Picks the reader by content marker or file extension. */
export function rawDrafts(name: string, content: string): Draft[] {
  const lower = name.toLowerCase();
  const extracted = fromExtracted(content, name);
  if (extracted) return extracted;
  if (lower.endsWith(".csv")) return fromCsv(content, name);
  if (lower.endsWith(".ics") || content.startsWith("BEGIN:VCALENDAR")) return fromIcs(content, name);
  if (lower.endsWith(".json")) return fromJson(content, name);
  return fromText(content, name);
}
