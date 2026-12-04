import { toPublicUser } from "./auth";
import { ApiError } from "./http";
import { getMyCurrentEntries, type MyEntry } from "./myEntriesService";
import { getMyProfile } from "./profileService";
import * as repo from "./repo";
import type { UserProfile } from "./repo";
import type { EntryStatus, PublicUser } from "./types";

// Everything the client needs to know who is signed in: identity, profile, current entries,
// unread notifications, and the organizations and queues the person can manage.

export type SessionOrganization = {
  orgId: string;
  name: string;
  role: "OWNER" | "ADMIN";
  adminQueueIds: string[];
};

export type SessionSnapshot = {
  user: PublicUser;
  profile: UserProfile;
  activeEntries: MyEntry[];
  unreadCount: number;
  canManage: boolean;
  organizations: SessionOrganization[];
};

const STATUS_RANK: Partial<Record<EntryStatus, number>> = { SERVING: 0, FIRST_IN_LINE: 1 };
const rankOf = (status: EntryStatus) => STATUS_RANK[status] ?? 2;

// Serving first, then next in line, then everyone else. Within a rank the closest position
// comes first and entries without a position (someone being served) come last.
function byUrgency(a: MyEntry, b: MyEntry): number {
  const rank = rankOf(a.entry.status) - rankOf(b.entry.status);
  if (rank !== 0) return rank;
  if (a.position !== b.position) {
    if (a.position === null) return 1;
    if (b.position === null) return -1;
    return a.position - b.position;
  }
  return a.entry.joinedAt.localeCompare(b.entry.joinedAt);
}

// Owned organizations first, then one entry per organization whose queues the person administers.
function affiliations(userId: string): SessionOrganization[] {
  const owned = repo.listOrganizationsByIds(repo.listOwnedOrgIds(userId)).map(
    (o): SessionOrganization => ({ orgId: o.orgId, name: o.name, role: "OWNER", adminQueueIds: [] })
  );

  const administered = new Map<string, { name: string; queueIds: string[] }>();
  for (const row of repo.listAdminQueueOrgs(userId)) {
    const group = administered.get(row.orgId) ?? { name: row.name, queueIds: [] };
    if (!group.queueIds.includes(row.queueId)) group.queueIds.push(row.queueId);
    administered.set(row.orgId, group);
  }

  return [
    ...owned,
    ...[...administered].map(
      ([orgId, group]): SessionOrganization => ({
        orgId,
        name: group.name,
        role: "ADMIN",
        adminQueueIds: group.queueIds,
      })
    ),
  ];
}

export function buildSession(userId: string): SessionSnapshot {
  const user = repo.findUserById(userId);
  if (!user) throw new ApiError(404, "NOT_FOUND", "User not found.");

  const organizations = affiliations(userId);

  return {
    user: toPublicUser(user),
    profile: getMyProfile(userId),
    activeEntries: getMyCurrentEntries(userId).sort(byUrgency),
    unreadCount: repo.countUnreadNotifications(userId),
    canManage: organizations.length > 0,
    organizations,
  };
}