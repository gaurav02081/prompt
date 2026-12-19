import type { Story } from "./types";

/** Formats a story as Markdown for the "Download .md" button. */
export function storyToMarkdown(story: Story): string {
  return [
    `# ${story.title}`,
    "",
    ...story.paragraphs.flatMap((p) => [p, ""]),
    "## Highlights",
    ...story.highlights.map((h) => `- ${h}`),
    "",
    "_Made with YearWise_",
  ].join("\n");
}

/** Formats a story as plain text for the clipboard. */
export function storyToPlainText(story: Story): string {
  return [story.title, "", ...story.paragraphs, "", ...story.highlights.map((h) => `• ${h}`)].join("\n");
}
