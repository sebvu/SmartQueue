export type AuthMode = "login" | "register";

// Anything except the exact register marker falls back to sign-in, so a
// hand-edited `?mode=` never breaks the page.
export function parseAuthMode(raw: unknown): AuthMode {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "register" ? "register" : "login";
}