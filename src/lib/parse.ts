import type { Entry } from "./types";

export const MAX_ENTRIES = 400;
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

function clip(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > MAX_ENTRY_CHARS ? `${t.slice(0, MAX_ENTRY_CHARS - 1)}…` : t;
}

type Draft = Omit<Entry, "id" | "private">;

function fromRecords(records: Record<string, string>[], source: string): Draft[] {
  return records.map((rec) => {
    const dateKey = Object.keys(rec).find((k) => /date|day|when|start|time|month/i.test(k));
    const text = Object.entries(rec)
      .filter(([, v]) => String(v ?? "").trim() !== "")
      .map(([k, v]) => `${k}: ${v}`)
      .join("; ");
    return { source, date: extractDate(dateKey ? String(rec[dateKey]) : text), text: clip(text) };
  });
}

function fromCsv(content: string, source: string): Draft[] {
  const [header, ...rows] = parseCsv(content);
  if (!header) return [];
  const records = rows.map((r) => Object.fromEntries(header.map((h, i) => [h.trim() || `col${i + 1}`, r[i] ?? ""])));
  return fromRecords(records, source);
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
      return { source, date, text: clip(`Calendar event: ${text || "(untitled)"}`) };
    });
}

function fromJson(content: string, source: string): Draft[] {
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

/** Turn one uploaded or pasted document into evidence drafts based on its name/content. */
export function parseDocument(name: string, content: string): Draft[] {
  const lower = name.toLowerCase();
  const trimmed = content.trim();
  if (!trimmed) return [];
  if (lower.endsWith(".csv")) return fromCsv(trimmed, name);
  if (lower.endsWith(".ics") || trimmed.startsWith("BEGIN:VCALENDAR")) return fromIcs(trimmed, name);
  if (lower.endsWith(".json")) return fromJson(trimmed, name);
  return fromText(trimmed, name);
}

/** Assign stable evidence IDs (E1, E2 …), preserving existing privacy flags, capped at MAX_ENTRIES. */
export function buildEntries(docs: { name: string; content: string }[], privateIds: Set<string> = new Set()): Entry[] {
  const drafts = docs.flatMap((d) => parseDocument(d.name, d.content));
  return drafts.slice(0, MAX_ENTRIES).map((d, i) => {
    const id = `E${i + 1}`;
    return { ...d, id, private: privateIds.has(id) };
  });
}
