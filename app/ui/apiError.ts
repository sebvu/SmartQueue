import type { ApiResult } from "@/app/lib/api";

// Picks the message a screen should show for a failed API result.
//
// The server sends actionable copy for `403` (no permission) and `409`
// (conflict/stale state) responses. Those must always be shown verbatim so the
// user learns what actually happened instead of seeing a generic failure. Any
// other status also prefers the server message, then a status-specific hint,
// and finally the caller's generic fallback (for example a network failure).
export function apiErrorMessage(
  result: Pick<ApiResult<unknown>, "status" | "message">,
  fallback: string,
  statusFallbacks: Partial<Record<number, string>> = {},
): string {
  if (result.message) return result.message;

  return statusFallbacks[result.status] ?? fallback;
}