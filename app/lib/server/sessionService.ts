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
// comes first; rank-2 statuses without a position (PENDING_APPROVAL, WAITLISTED, VERIFIED)
// sort after people actually in line because null positions go last. Ties go to whoever joined earliest.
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

// One entry per organization: owned orgs first (carrying any queues administered there),
// then organizations known only through administered queues.
async function affiliations(userId: string): Promise<SessionOrganization[]> {
  const administered = new Map<string, { name: string; queueIds: string[] }>();
  for (const row of await repo.listAdminQueueOrgs(userId)) {
    const group = administered.get(row.orgId) ?? { name: row.name, queueIds: [] };
    if (!group.queueIds.includes(row.queueId)) group.queueIds.push(row.queueId);
    administered.set(row.orgId, group);
  }

  const ownedIds = new Set(await repo.listOwnedOrgIds(userId));
  const owned = (await repo.listOrganizationsByIds([...ownedIds])).map(
    (o): SessionOrganization => ({
      orgId: o.orgId,
      name: o.name,
      role: "OWNER",
      adminQueueIds: administered.get(o.orgId)?.queueIds ?? [],
    })
  );

  return [
    ...owned,
    ...[...administered]
      .filter(([orgId]) => !ownedIds.has(orgId))
      .map(
        ([orgId, group]): SessionOrganization => ({
          orgId,
          name: group.name,
          role: "ADMIN",
          adminQueueIds: group.queueIds,
        })
      ),
  ];
}

export async function buildSession(userId: string): Promise<SessionSnapshot> {
  const user = await repo.findUserById(userId);
  if (!user) throw new ApiError(404, "NOT_FOUND", "User not found.");

  const organizations = await affiliations(userId);
  const [profile, activeEntries, unreadCount] = await Promise.all([
    getMyProfile(userId),
    getMyCurrentEntries(userId),
    repo.countUnreadNotifications(userId),
  ]);

  return {
    user: toPublicUser(user),
    profile,
    activeEntries: activeEntries.sort(byUrgency),
    unreadCount,
    canManage: organizations.length > 0,
    organizations,
  };
}