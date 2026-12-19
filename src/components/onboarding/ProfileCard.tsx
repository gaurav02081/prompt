"use client";

import { PROFILE_MAX_CHARS, PROFILE_TEMPLATE, parseProfileName } from "@/lib/profile";
import { INPUT_CLASS } from "../workspace/constants";
import { Card } from "../ui";

interface ProfileCardProps {
  profile: string;
  onChange: (profile: string) => void;
  onError: (message: string) => void;
}

const MAX_FILE_BYTES = 50_000;

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([PROFILE_TEMPLATE], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "me.md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** "About you (me.md)": a short profile that personalises the AI; only the first name is ever shown. */
export default function ProfileCard({ profile, onChange, onError }: ProfileCardProps) {
  const name = parseProfileName(profile);

  async function onFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return onError(`${file.name} is too large for a profile. Keep me.md short.`);
    onChange((await file.text()).slice(0, PROFILE_MAX_CHARS));
  }

  return (
    <Card className="!p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor="profile" className="font-semibold">
          About you <span className="font-normal text-white/55">(me.md)</span>
        </label>
        <span className="text-xs text-white/55">{name ? `Personalising for ${name}` : "Optional"}</span>
      </div>
      <p id="profile-hint" className="mt-0.5 text-xs text-white/55">
        Used only to personalise the AI. Never shown in your shareable story except your first name.
      </p>
      <textarea
        id="profile"
        aria-describedby="profile-hint"
        value={profile}
        maxLength={PROFILE_MAX_CHARS}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        placeholder={"# Your name\nRole: …\nGoals for next year: …\nWhat matters to me: …"}
        className={`mt-2 ${INPUT_CLASS} font-mono text-xs`}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
        <label htmlFor="profile-file" className="sr-only">
          Upload me.md
        </label>
        <input
          id="profile-file"
          type="file"
          accept=".md,.txt,text/markdown,text/plain"
          onChange={(e) => onFile(e.currentTarget)}
          className="text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-white/15 file:px-2.5 file:py-1 file:text-white"
        />
        <button type="button" onClick={downloadTemplate} className="text-[#64b5ff] hover:underline">
          Download template
        </button>
        {profile && (
          <button type="button" onClick={() => onChange("")} className="text-white/60 hover:text-white">
            Clear
          </button>
        )}
        <span className="ml-auto text-white/40">
          {profile.length}/{PROFILE_MAX_CHARS}
        </span>
      </div>
    </Card>
  );
}
