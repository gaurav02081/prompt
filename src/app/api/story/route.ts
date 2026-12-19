import { protectedRoute } from "@/lib/api";
import { storyRequest } from "@/lib/schemas";
import { writeStory } from "@/lib/service";

export const maxDuration = 120;

export const POST = protectedRoute(storyRequest, ({ entries, analysis, tone, privateWords, mode, lang, profile }) =>
  writeStory(entries, analysis, tone, privateWords, mode, lang, profile),
);
