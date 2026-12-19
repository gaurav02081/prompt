import { protectedRoute } from "@/lib/api";
import { analyzeRequest } from "@/lib/schemas";
import { analyzeYear } from "@/lib/service";

export const maxDuration = 120;

// Private records are analysed for the user's own eyes only; they are stripped from the shareable story.
export const POST = protectedRoute(analyzeRequest, async ({ entries, mode, lang, profile }) => ({
  analysis: await analyzeYear(entries, mode, lang, profile),
}));
