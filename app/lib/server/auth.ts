import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "./config";
import { ApiError } from "./http";
import * as repo from "./repo";
import { generateId } from "./store";
import type { PublicUser, User } from "./types";

// "Logged in" means the request carries a valid session token, either in the
// sq_session cookie (what the browser sends) or an "Authorization: Bearer <token>" header
// (handy for tests and tools). Tokens are stored in the session table.

export function parseCookies(header: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    if (key) cookies[key] = part.slice(index + 1).trim();
  }
  return cookies;
}

export function getSessionToken(request: Request): string | null {
  const fromCookie = parseCookies(request.headers.get("cookie"))[SESSION_COOKIE];
  if (fromCookie) return fromCookie;
  const authorization = request.headers.get("authorization");
  if (authorization && authorization.toLowerCase().startsWith("bearer ")) {
    return authorization.slice(7).trim() || null;
  }
  return null;
}

export async function createSession(userId: string): Promise<string> {
  const token = generateId();
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
  await repo.insertSession(token, userId, expiresAt);
  return token;
}

export async function destroySession(token: string): Promise<void> {
  await repo.deleteSession(token);
}

export async function getCurrentUser(request: Request): Promise<User | null> {
  const token = getSessionToken(request);
  if (!token) return null;
  return repo.findUserBySession(token);
}

export async function requireUser(request: Request): Promise<User> {
  const user = await getCurrentUser(request);
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Please log in to continue.");
  return user;
}

// Never send a User straight to the front end, because it includes passwordHash.
export function toPublicUser(user: User): PublicUser {
  return {
    userId: user.userId,
    name: user.name,
    email: user.email,
    authProvider: user.authProvider,
    role: user.role,
    createdAt: user.createdAt,
  };
}

// Values for the Set-Cookie header on login, register, and logout.
export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}