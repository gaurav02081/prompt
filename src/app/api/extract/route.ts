import { protectedRoute } from "@/lib/api";
import { extractRequest } from "@/lib/schemas";
import { extractFile } from "@/lib/service";

export const maxDuration = 60;

// Gemini reads the file (screenshot or PDF); rows are validated before they can become evidence.
// The file is not stored: it is forwarded to Gemini once and the rows go back to the browser.
export const POST = protectedRoute(extractRequest, async ({ fileName, mimeType, data, category }) =>
  extractFile(fileName, mimeType, data, category),
);
