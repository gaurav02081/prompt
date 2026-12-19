import { protectedRoute } from "@/lib/api";
import { planRequest } from "@/lib/schemas";
import { planYear } from "@/lib/service";

export const maxDuration = 120;

export const POST = protectedRoute(planRequest, async ({ entries, analysis, goals, mode, lang, profile }) => ({
  plan: await planYear(entries, analysis, goals, mode, lang, profile),
}));
