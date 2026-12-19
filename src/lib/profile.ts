/**
 * The user's "me.md": a short free-text profile that personalises the AI. Pure helpers plus
 * SSR-safe localStorage access. Only the first name is ever shown on screen or in shared output.
 */

export const PROFILE_MAX_CHARS = 2000;
export const PROFILE_STORAGE_KEY = "yearwise-profile-v1";

export const PROFILE_TEMPLATE = `# Your name
Role: student / engineer / founder…
Goals for next year: …
What matters to me: …
Things I want YearWise to notice: …
`;

/** Words that look like names when capitalised but are not ("I am Tired", "# About me"). */
const NOT_A_NAME = new Set(
  (
    "a an the i im me my mine myself you your yours name names profile about hello hi hey welcome notes note role goals goal " +
    "student engineer developer designer founder tired happy sad sure not so very really just still also here there from in at " +
    "on of to and or but trying working looking going feeling doing currently new back done fine good ok okay glad sorry busy " +
    "excited learning based living writing building this that it is was am are be been who what when why how year yearwise today " +
    "untitled template md me.md"
  ).split(" "),
);

const WORD = /[\p{L}][\p{L}'’-]*/u;

function capitalise(word: string): string {
  return word.charAt(0).toLocaleUpperCase() + word.slice(1).toLocaleLowerCase();
}

/** First word of `text` as a name, or null when it is empty or a common word. */
function firstName(text: string, requireCapital: boolean): string | null {
  const match = text.trim().match(WORD);
  if (!match || match.index !== 0) return null;
  const word = match[0];
  if (word.length < 2 || NOT_A_NAME.has(word.toLowerCase())) return null;
  if (requireCapital && word.charAt(0) !== word.charAt(0).toLocaleUpperCase()) return null;
  return capitalise(word);
}

/**
 * Extracts the user's first name from a me.md. Understands, in this order:
 * "name: Gaurav" / "Name - Gaurav Karmakar" (frontmatter or a line), the first "# H1", and
 * "I'm Gaurav" / "I am Gaurav" / "My name is Gaurav". Returns null when no name is found.
 */
export function parseProfileName(md: string): string | null {
  if (!md) return null;
  const text = md.replace(/\*\*|__/g, "");

  const keyed = text.match(/^[ \t]*(?:[-*][ \t]+)?(?:full[ \t]+|first[ \t]+)?name[ \t]*[:=\-–—][ \t]*["']?(.+)$/im);
  if (keyed) {
    const name = firstName(keyed[1], false);
    if (name) return name;
  }

  const h1 = text.match(/^#[ \t]+(.+)$/m);
  if (h1) {
    const title = h1[1].replace(/^(?:about|hi,?|hey,?|hello,?)[ \t]+(?:i'?m[ \t]+)?/i, "");
    const name = firstName(title, true);
    if (name) return name;
  }

  for (const phrase of text.matchAll(/\b(?:my name is|i['’]m|i am|call me)[ \t]+(.+)/gi)) {
    const name = firstName(phrase[1], true);
    if (name) return name;
  }
  return null;
}

/** Trims and clips a profile before it is sent to the AI. */
export function cleanProfile(md: string): string {
  return (md ?? "").trim().slice(0, PROFILE_MAX_CHARS).trim();
}

/** Reads the saved profile; "" during SSR or when storage is unavailable. */
export function loadProfile(): string {
  if (typeof window === "undefined") return "";
  try {
    return (window.localStorage.getItem(PROFILE_STORAGE_KEY) ?? "").slice(0, PROFILE_MAX_CHARS);
  } catch {
    return "";
  }
}

/** Saves (or, when empty, removes) the profile. Silently ignores storage errors. */
export function saveProfile(md: string): void {
  if (typeof window === "undefined") return;
  try {
    if (md.trim()) window.localStorage.setItem(PROFILE_STORAGE_KEY, md.slice(0, PROFILE_MAX_CHARS));
    else window.localStorage.removeItem(PROFILE_STORAGE_KEY);
  } catch {
    // Private mode or quota: the profile still works for this session.
  }
}
