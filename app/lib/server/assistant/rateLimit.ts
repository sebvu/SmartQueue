import { ASSISTANT } from "../config";
import { ApiError } from "../http";
import * as repo from "../repo";
import { generateId } from "../store";

const MINUTE = 60_000;
const DAY = 86_400_000;

export async function assertAssistantQuota(userId: string): Promise<void> {
  const now = Date.now();
  if (await repo.countAssistantTurns(userId, new Date(now - MINUTE).toISOString()) >= ASSISTANT.perMinute) {
    throw new ApiError(429, "RATE_LIMITED", "Give me a moment — try again in a few seconds.");
  }
  if (await repo.countAssistantTurns(userId, new Date(now - DAY).toISOString()) >= ASSISTANT.perDay) {
    throw new ApiError(429, "RATE_LIMITED", "That is a lot of questions today. Try again tomorrow.");
  }
}

export async function cleanupAssistantTurns(): Promise<void> {
  await repo.deleteAssistantTurnsBefore(
    new Date(Date.now() - ASSISTANT.turnRetentionHours * 3_600_000).toISOString()
  );
}

export async function recordAssistantTurn(userId: string): Promise<void> {
  await repo.insertAssistantTurn(userId, generateId(), new Date().toISOString());
  if (Math.random() < 0.05) await cleanupAssistantTurns();
}