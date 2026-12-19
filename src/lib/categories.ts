/**
 * Life categories a year is reviewed through. Each evidence record belongs to exactly one,
 * detected from the file name, CSV headers or the record text. Pure and dependency-free.
 */

export const CATEGORIES = ["finance", "screenTime", "calendar", "photos", "aiChats", "productivity", "journal"] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_META: Record<Category, { label: string; icon: string; hint: string }> = {
  finance: { label: "Finance", icon: "💸", hint: "PhonePe / UPI / bank statement (PDF, CSV or screenshot)" },
  screenTime: { label: "Screen time", icon: "📱", hint: "App-wise screen-time screenshots or CSV" },
  calendar: { label: "Calendar", icon: "📅", hint: "Google Calendar .ics export or screenshots" },
  photos: { label: "Memories", icon: "📸", hint: "Google Photos Takeout JSON or a few photos" },
  aiChats: { label: "AI chats", icon: "🤖", hint: "ChatGPT or Claude conversations.json export" },
  productivity: { label: "Productivity", icon: "✅", hint: "GitHub activity, task or habit logs (CSV, notes)" },
  journal: { label: "Journal", icon: "📓", hint: "Notes, diary entries, retrospectives" },
};

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}

/** Ordered: the first rule whose pattern matches wins, so specific signals come before generic ones. */
const RULES: [Category, RegExp][] = [
  ["aiChats", /\b(chatgpt|claude|gemini chat|conversations?\.json|prompt|assistant)\b/i],
  [
    "finance",
    /(₹|\brs\.?\s?\d|\binr\b|\bupi\b|phonepe|paytm|gpay|\bdebit\b|\bcredit\b|paid to|received from|amount|transaction|expense|salary)/i,
  ],
  ["screenTime", /\b(screen ?time|digital wellbeing|app usage|pickups?|notifications?)\b|\b\d+\s?h(?:rs?)?\s?\d*\s?m(?:in)?\b/i],
  ["calendar", /\.ics\b|\b(calendar|meeting|dtstart|vevent|standup|sync|appointment|interview)\b/i],
  ["photos", /\.(jpe?g|heic|png)\b|\b(photos?|img_\w*|phototakentime|geodata|selfie|trip|album)\b/i],
  ["productivity", /\b(task|todo|done|shipped|deadline|sprint|commit|habit|streak|pomodoro|focus|project|leetcode)\b/i],
];

/** Picks a category from a source name first (most reliable), then the record text. */
export function detectCategory(source: string, text = ""): Category {
  for (const [category, pattern] of RULES) if (pattern.test(source)) return category;
  for (const [category, pattern] of RULES) if (pattern.test(text)) return category;
  return "journal";
}

/**
 * Money in a record, in rupees. Negative for spending, positive for money received.
 * Understands "₹1,250", "Rs. 99", "INR 500" and DEBIT / CREDIT / "Paid to" / "Received from" wording.
 */
export function extractAmount(text: string): number | null {
  const match = text.match(/(?:₹|\brs\.?|\binr)\s?(\d[\d,]*(?:\.\d{1,2})?)|\bamount\D{0,4}(\d[\d,]*(?:\.\d{1,2})?)/i);
  if (!match) return null;
  const value = Number((match[1] ?? match[2]).replace(/,/g, ""));
  if (!Number.isFinite(value)) return null;
  const incoming = /\b(credit(?:ed)?|received from|refund|cashback|salary)\b/i.test(text);
  return incoming ? value : -value;
}

/** Minutes of usage in text such as "3h 20m", "2 hrs", "45 min" or "1:30 h". */
export function extractMinutes(text: string): number | null {
  const hm = text.match(/\b(\d{1,2})\s?h(?:rs?|ours?)?\s?(?:(\d{1,2})\s?m(?:in(?:utes?)?)?)?\b/i);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2] ?? 0);
  const m = text.match(/\b(\d{1,4})\s?m(?:in(?:utes?)?|ins)\b/i);
  return m ? Number(m[1]) : null;
}
