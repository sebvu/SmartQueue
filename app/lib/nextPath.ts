const DEFAULT_NEXT = "/user-dashboard";

// `next` is a same-site path the sign-in page may send someone to after login.
// It must be a root-relative path: `//host` is protocol-relative, and a browser
// treats a leading `/\` the same way, so both fall back to the dashboard.
export function sanitizeNext(raw: unknown): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : DEFAULT_NEXT;
}