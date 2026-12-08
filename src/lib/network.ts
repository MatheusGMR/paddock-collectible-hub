// One definition of "the network is the problem", so queued work waits instead of failing.
export const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

export function isNetworkError(error: unknown): boolean {
  if (isOffline()) return true;
  const detail = (error ?? {}) as { name?: string; message?: string; status?: number | string; statusCode?: number | string };
  const status = Number(detail.status ?? detail.statusCode);
  if ([408, 502, 503, 504].includes(status)) return true;
  const text = `${detail.name ?? ""} ${detail.message ?? (typeof error === "string" ? error : "")}`;
  return /failed to fetch|load failed|networkerror|network request failed|fetch failed|timed? ?out|retryablefetch|internet connection|network connection/i.test(text);
}
