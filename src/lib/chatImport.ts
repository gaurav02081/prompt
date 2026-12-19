import type { Category } from "./categories";

/**
 * Reads AI-assistant chat exports (ChatGPT and Claude `conversations.json`) into one evidence
 * draft per conversation: when it happened, what it was about and the first thing the user asked.
 * Exports can hold thousands of chats, so a time-spread sample is kept to leave room for other data.
 */

export const MAX_CHATS = 120;
const MAX_ASK_CHARS = 280;

export interface ChatDraft {
  source: string;
  date: string | null;
  text: string;
  category: Category;
}

interface Conversation {
  app: "ChatGPT" | "Claude";
  title: string;
  date: string | null;
  firstAsk: string;
  messages: number;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Accepts a Unix time in seconds (ChatGPT) or an ISO string (Claude); returns YYYY-MM-DD. */
function toDay(value: unknown): string | null {
  const ms = typeof value === "number" ? value * 1000 : Date.parse(str(value));
  return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString().slice(0, 10) : null;
}

function readChatGpt(conv: Json): Conversation | null {
  if (!isObject(conv.mapping)) return null;
  const turns = Object.values(conv.mapping)
    .map((node) => (isObject(node) && isObject(node.message) ? node.message : null))
    .filter((m): m is Json => m !== null && isObject(m.author) && isObject(m.content))
    .map((m) => ({
      role: str((m.author as Json).role),
      time: typeof m.create_time === "number" ? m.create_time : 0,
      text: (Array.isArray((m.content as Json).parts) ? ((m.content as Json).parts as unknown[]) : []).map(str).join(" ").trim(),
    }))
    .filter((t) => t.text && (t.role === "user" || t.role === "assistant"))
    .sort((a, b) => a.time - b.time);
  return {
    app: "ChatGPT",
    title: str(conv.title),
    date: toDay(conv.create_time),
    firstAsk: turns.find((t) => t.role === "user")?.text ?? "",
    messages: turns.length,
  };
}

function readClaude(conv: Json): Conversation | null {
  if (!Array.isArray(conv.chat_messages)) return null;
  const turns = conv.chat_messages.filter(isObject);
  return {
    app: "Claude",
    title: str(conv.name),
    date: toDay(conv.created_at),
    firstAsk: str(turns.find((m) => m.sender === "human")?.text),
    messages: turns.length,
  };
}

/** Keeps at most `max` items, evenly spread across the (date-sorted) list so every month stays represented. */
export function spreadSample<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const step = items.length / max;
  return Array.from({ length: max }, (_, i) => items[Math.floor(i * step)]);
}

const oneLine = (text: string, max: number) => {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

/** Returns drafts when `content` is a ChatGPT or Claude export, otherwise null (so other parsers can try). */
export function parseChatExport(content: string, source: string): ChatDraft[] | null {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    return null;
  }
  if (!Array.isArray(data) || data.length === 0) return null;
  const conversations = data
    .filter(isObject)
    .map((c) => readChatGpt(c) ?? readClaude(c))
    .filter((c): c is Conversation => c !== null && (c.title !== "" || c.firstAsk !== ""));
  if (conversations.length === 0) return null;

  conversations.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  return spreadSample(conversations, MAX_CHATS).map((c) => ({
    source,
    date: c.date,
    category: "aiChats",
    text: oneLine(
      `AI chat (${c.app}): "${c.title || "untitled"}" — ${c.messages} messages. First ask: ${oneLine(c.firstAsk, MAX_ASK_CHARS) || "(none)"}`,
      600,
    ),
  }));
}
