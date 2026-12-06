import { ApiError } from "./http";
import { createSession, toPublicUser } from "./auth";
import { hashPassword } from "./password";
import * as repo from "./repo";
import { generateId } from "./store";
import type { PublicUser, User } from "./types";

// Creates a new account with a hashed password and signs the person in.
// Emails are compared in lower case, so Sam@Example.com and sam@example.com are the same account.
export async function registerUser(
  username: string,
  email: string,
  password: string
): Promise<{ token: string; user: PublicUser }> {
  const cleanEmail = email.trim().toLowerCase();
  if (await repo.findUserByEmail(cleanEmail)) {
    throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists.", {
      email: "An account with this email already exists.",
    });
  }
  const user: User = {
    userId: generateId(),
    name: username.trim(),
    email: cleanEmail,
    authProvider: "GENERAL",
    role: "USER",
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };
  await repo.insertUser(user);
  return { token: await createSession(user.userId), user: toPublicUser(user) };
}