import { protectedRoute } from "@/lib/api";
import { fetchGithubYear, githubRequest } from "@/lib/github";

export const maxDuration = 30;

// Imports a year of public GitHub activity as productivity evidence. GitHub errors (unknown user,
// rate limit) surface as `{ error }` with a matching status through protectedRoute's mapper.
export const POST = protectedRoute(githubRequest, async ({ username, year }) => fetchGithubYear(username, year));
