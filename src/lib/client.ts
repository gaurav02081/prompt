/** Browser-side helper for the YearWise JSON API. */

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * POSTs JSON and returns the parsed response. Throws `ApiError` with the server's message on
 * failure; a 401 means the session expired, so the page reloads to show the sign-in screen.
 */
export async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError("Network error. Check your connection and try again.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401) window.location.reload();
  if (!res.ok) throw new ApiError(data.error ?? "Request failed", res.status);
  return data;
}
