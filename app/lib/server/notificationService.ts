import { ApiError } from "./http";
import * as repo from "./repo";
import type { AppNotification } from "./types";

// A user's notifications. Everything is scoped to the userId, so nobody can see or change someone else's.

// Newest first.
export async function listNotifications(userId: string): Promise<AppNotification[]> {
  return repo.listNotificationsForUser(userId);
}

// A missing notification and someone else's notification both give 404, so ids can't be probed.
export async function setNotificationRead(
  userId: string,
  notificationId: string,
  isRead: boolean
): Promise<AppNotification> {
  if (!(await repo.findNotification(userId, notificationId))) {
    throw new ApiError(404, "NOT_FOUND", "Notification not found.");
  }
  await repo.setNotificationStatus(userId, notificationId, isRead);
  return (await repo.findNotification(userId, notificationId))!;
}

export async function markAllNotificationsRead(userId: string): Promise<{ updated: number }> {
  return { updated: await repo.markAllNotificationsViewed(userId) };
}

// Used by other modules (join, serve next, remove) to tell a user something happened.
export async function addNotification(
  userId: string,
  entryId: string | null,
  type: AppNotification["type"],
  message: string
): Promise<AppNotification> {
  const created: AppNotification = {
    notificationId: crypto.randomUUID(),
    userId,
    entryId,
    type,
    message,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  await repo.insertNotification(created);
  return created;
}