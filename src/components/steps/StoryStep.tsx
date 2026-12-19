"use client";

import { useState } from "react";
import { storyToMarkdown, storyToPlainText } from "@/lib/storyExport";
import type { Story } from "@/lib/types";
import { STORY_TONES } from "../workspace/constants";
import { Button, Card, StepHeading } from "../ui";

interface StoryStepProps {
  story: Story | null;
  excluded: number;
  privateCount: number;
  wordList: string[];
  writing: boolean;
  disabled: boolean;
  onMakeStory: (tone: string) => void;
  onPlayWrapped: () => void;
  onStatus: (message: string) => void;
  headingRef: React.Ref<HTMLHeadingElement>;
}

function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Step 5: the privacy-safe public story (copy / download) and the Year Wrapped slides. */
export default function StoryStep(props: StoryStepProps) {
  const { story, excluded, privateCount, wordList, writing, disabled, onMakeStory, onPlayWrapped, onStatus, headingRef } = props;
  const [tone, setTone] = useState(STORY_TONES[0]);

  async function copy(s: Story) {
    try {
      await navigator.clipboard.writeText(storyToPlainText(s));
      onStatus("Story copied to clipboard.");
    } catch {
      onStatus("Copy failed. Select the text and copy it manually.");
    }
  }

  function download(s: Story) {
    downloadText("my-year-in-review.md", storyToMarkdown(s), "text/markdown");
    onStatus("Story downloaded.");
  }

  return (
    <section aria-labelledby="h-story" className="space-y-4">
      <StepHeading id="h-story" headingRef={headingRef}>
        Your shareable year-in-review
      </StepHeading>
      <button
        type="button"
        onClick={onPlayWrapped}
        className="group flex w-full items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#1db954] via-[#ff416c] to-[#8e2de2] p-5 text-left shadow-xl transition hover:brightness-110"
      >
        <span>
          <span className="block text-sm font-bold uppercase tracking-wider text-white/85">New</span>
          <span className="block text-2xl font-black">Play your Year Wrapped ▶</span>
          <span className="block text-sm text-white/85">Story-style slides of your year, built only from public data.</span>
        </span>
        <span aria-hidden="true" className="text-5xl transition group-hover:scale-110">
          🎧
        </span>
      </button>
      <Card>
        <p className="text-sm text-white/80">
          Private records ({privateCount}) and any insight you hid or that relies on private records are removed <strong>before</strong>{" "}
          anything is sent to the AI, so they cannot leak into the story.{" "}
          {wordList.length > 0 && (
            <>
              Private words masked: <strong>{wordList.join(", ")}</strong>.
            </>
          )}
        </p>
        <label htmlFor="tone" className="mt-3 block text-sm font-medium">
          Tone
        </label>
        <select
          id="tone"
          value={tone}
          onChange={(e) => setTone(e.target.value)}
          className="mt-1 rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-sm"
        >
          {STORY_TONES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <Button className="ml-2" onClick={() => onMakeStory(tone)} disabled={disabled}>
          {writing ? "Writing…" : story ? "Rewrite story" : "Write my story"}
        </Button>
      </Card>
      {story && (
        <Card className="space-y-3">
          <h2 className="text-xl font-bold">{story.title}</h2>
          {story.paragraphs.map((p, i) => (
            <p key={i} className="text-white/90">
              {p}
            </p>
          ))}
          <ul className="list-disc pl-5 text-white/80">
            {story.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          <p className="text-xs text-white/45">
            {excluded} private record{excluded === 1 ? "" : "s"} excluded from this story.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => copy(story)}>
              Copy story
            </Button>
            <Button variant="ghost" onClick={() => download(story)}>
              Download .md
            </Button>
          </div>
        </Card>
      )}
    </section>
  );
}
