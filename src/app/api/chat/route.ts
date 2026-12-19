import { protectedRoute } from "@/lib/api";
import { chatRequest } from "@/lib/schemas";
import { askYear } from "@/lib/service";

export const maxDuration = 120;

export const POST = protectedRoute(chatRequest, async ({ entries, analysis, history, question, mode, lang, profile }) => ({
  reply: await askYear(entries, analysis, history, question, mode, lang, profile),
}));
