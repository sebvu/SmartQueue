import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE } from "./config";
import { ApiError } from "./http";
import * as repo from "./repo";
import type { User } from "./types";

export async function getUserFromCookies(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? await repo.findUserBySession(token) : null;
}

export async function ensureSession(): Promise<User> {
  const user = await getUserFromCookies();
  if (!user) redirect("/home");
  return user;
}

export async function requireUserFromCookies(): Promise<User> {
  const user = await getUserFromCookies();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Please log in to continue.");
  return user;
}
