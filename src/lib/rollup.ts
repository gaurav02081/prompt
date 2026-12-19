import type { Draft } from "./parsers";

/**
 * A year of UPI payments is often 1,000+ rows, far more than the evidence cap. Sampling them would
 * make every ₹ total wrong, so large statements are summarised instead: per month, the biggest
 * merchants keep their own record and the long tail becomes one "other payments" record. Every
 * rupee is still counted exactly; only the granularity changes.
 */

/** Statements with more money rows than this are summarised. */
export const ROLLUP_THRESHOLD = 120;
/** Rough number of records a summarised statement should produce. */
const TARGET_ROWS = 100;

const fmtMonth = (m: string) =>
  /^\d{4}-\d{2}$/.test(m)
    ? new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" })
    : "undated months";
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

interface Group {
  label: string;
  total: number;
  drafts: Draft[];
}

function summarise(source: string, month: string, g: Group, spending: boolean): Draft {
  if (g.drafts.length === 1) return g.drafts[0]; // a single payment keeps its original, more specific record
  const verb = spending ? `payments to ${g.label}` : `credits from ${g.label}`;
  return {
    source,
    date: month === "undated" ? null : month,
    category: "finance",
    label: g.label,
    amount: spending ? -g.total : g.total,
    text: `${g.drafts.length} ${verb} in ${fmtMonth(month)}: ${rupees(g.total)} total`,
  };
}

/** Groups one month's payments (or credits) by merchant: top `keep` merchants, then "others". */
function rollMonth(source: string, month: string, drafts: Draft[], keep: number, spending: boolean): Draft[] {
  const byLabel = new Map<string, Group>();
  for (const d of drafts) {
    const label = d.label?.trim() || "Unknown";
    const g = byLabel.get(label) ?? { label, total: 0, drafts: [] };
    g.total += Math.abs(d.amount ?? 0);
    g.drafts.push(d);
    byLabel.set(label, g);
  }
  const groups = [...byLabel.values()].sort((a, b) => b.total - a.total);
  const top = groups.slice(0, keep).map((g) => summarise(source, month, g, spending));
  const rest = groups.slice(keep);
  if (rest.length === 0) return top;
  const tail: Group = { label: spending ? "other merchants" : "other senders", total: 0, drafts: rest.flatMap((g) => g.drafts) };
  tail.total = rest.reduce((sum, g) => sum + g.total, 0);
  return [...top, summarise(source, month, tail, spending)];
}

/** Summarises the money rows of one parsed document when there are too many; other rows pass through. */
export function rollupFinance(drafts: Draft[]): Draft[] {
  const money = drafts.filter((d) => d.category === "finance" && typeof d.amount === "number" && d.amount !== 0);
  if (money.length <= ROLLUP_THRESHOLD) return drafts;

  const months = new Map<string, Draft[]>();
  for (const d of money) {
    const key = d.date?.slice(0, 7) ?? "undated";
    months.set(key, [...(months.get(key) ?? []), d]);
  }
  const keep = Math.max(2, Math.floor(TARGET_ROWS / months.size) - 3);
  const source = money[0].source;
  const rolled = [...months.keys()].sort().flatMap((month) => {
    const rows = months.get(month)!;
    const spent = rows.filter((d) => d.amount! < 0);
    const received = rows.filter((d) => d.amount! > 0);
    return [...rollMonth(source, month, spent, keep, true), ...rollMonth(source, month, received, 2, false)];
  });
  const moneySet = new Set(money);
  return [...drafts.filter((d) => !moneySet.has(d)), ...rolled];
}
