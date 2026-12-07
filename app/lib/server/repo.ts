import { getDb, refreshPositions, WAITING_ORDER_SQL } from "./db";
import type {
  CustomRole,
  AdminPermission,
  AppNotification,
  EntryStatus,
  Organization,
  Queue,
  QueueEntry,
  User,
} from "./types";

// Every database read and write goes through this file. Routes and services never write SQL.
// Each function turns database rows (snake_case) into the objects in types.ts (camelCase).
// Changes that touch more than one table run inside a transaction, so they happen all together or not at all.
// The database client is async; callers await these functions.

// ---------------------------------------------------------------- users

type UserRow = {
  user_id: string;
  full_name: string;
  email: string;
  auth_provider: User["authProvider"];
  role: User["role"];
  password_hash: string | null;
  created_at: string;
};

const USER_SELECT = `
  SELECT c.user_id, p.full_name, c.email, c.auth_provider, c.role, c.password_hash, c.created_at
  FROM user_credentials c JOIN user_profile p ON p.user_id = c.user_id`;

function toUser(r: UserRow): User {
  return {
    userId: r.user_id,
    name: r.full_name,
    email: r.email,
    authProvider: r.auth_provider,
    role: r.role,
    passwordHash: r.password_hash,
    createdAt: r.created_at,
  };
}

export async function findUserById(userId: string): Promise<User | null> {
  const row = await getDb().prepare(`${USER_SELECT} WHERE c.user_id = ?`).get(userId) as UserRow | undefined;
  return row ? toUser(row) : null;
}

// Email matching ignores upper and lower case (the column is COLLATE NOCASE).
export async function findUserByEmail(email: string): Promise<User | null> {
  const row = await getDb().prepare(`${USER_SELECT} WHERE c.email = ?`).get(email.trim()) as UserRow | undefined;
  return row ? toUser(row) : null;
}

export async function listUsers(): Promise<User[]> {
  return (await getDb().prepare(`${USER_SELECT} ORDER BY c.created_at, c.user_id`).all() as UserRow[]).map(toUser);
}

// Creates the login row and the profile row together. Throws if the email is already used.
export async function insertUser(user: User): Promise<void> {
  const db = getDb();
  await db.transaction(async () => {
    await db.prepare(
      `INSERT INTO user_credentials (user_id, email, password_hash, auth_provider, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(user.userId, user.email, user.passwordHash, user.authProvider, user.role, user.createdAt);
    await db.prepare("INSERT INTO user_profile (user_id, full_name, email) VALUES (?, ?, ?)").run(
      user.userId, user.name, user.email
    );
  });
}

export type UserProfile = {
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  preferences: Record<string, unknown> | null;
};

type ProfileRow = { user_id: string; full_name: string; email: string; phone: string | null; preferences: string | null };

function toProfile(r: ProfileRow): UserProfile {
  let preferences: Record<string, unknown> | null = null;
  if (r.preferences) {
    try {
      preferences = JSON.parse(r.preferences) as Record<string, unknown>;
    } catch {
      preferences = null;
    }
  }
  return { userId: r.user_id, fullName: r.full_name, email: r.email, phone: r.phone, preferences };
}

export async function getProfile(userId: string): Promise<UserProfile | null> {
  const row = await getDb()
    .prepare("SELECT user_id, full_name, email, phone, preferences FROM user_profile WHERE user_id = ?")
    .get(userId) as ProfileRow | undefined;
  return row ? toProfile(row) : null;
}

export async function updateProfile(
  userId: string,
  changes: { fullName?: string; phone?: string | null; preferences?: Record<string, unknown> | null }
): Promise<UserProfile | null> {
  const current = await getProfile(userId);
  if (!current) return null;
  const fullName = changes.fullName ?? current.fullName;
  const phone = changes.phone === undefined ? current.phone : changes.phone;
  const preferences = changes.preferences === undefined ? current.preferences : changes.preferences;
  await getDb()
    .prepare("UPDATE user_profile SET full_name = ?, phone = ?, preferences = ? WHERE user_id = ?")
    .run(fullName, phone, preferences === null ? null : JSON.stringify(preferences), userId);
  return getProfile(userId);
}

// ---------------------------------------------------------------- sessions

export async function insertSession(token: string, userId: string, expiresAt: string): Promise<void> {
  await getDb()
    .prepare("INSERT INTO session (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .run(token, userId, new Date().toISOString(), expiresAt);
}

export async function deleteSession(token: string): Promise<void> {
  await getDb().prepare("DELETE FROM session WHERE token = ?").run(token);
}

export async function sessionExists(token: string): Promise<boolean> {
  return !!(await getDb()
    .prepare("SELECT 1 FROM session WHERE token = ? AND expires_at > ?")
    .get(token, new Date().toISOString()));
}

export async function findUserBySession(token: string): Promise<User | null> {
  const row = await getDb()
    .prepare(`${USER_SELECT} JOIN session s ON s.user_id = c.user_id WHERE s.token = ? AND s.expires_at > ?`)
    .get(token, new Date().toISOString()) as UserRow | undefined;
  if (row) return toUser(row);
  await getDb().prepare("DELETE FROM session WHERE expires_at <= ?").run(new Date().toISOString());
  return null;
}

// ---------------------------------------------------------------- organizations and admins

type OrgRow = { org_id: string; owner_id: string; name: string; total_capacity_limit: number; created_at: string };

export async function findOrganization(orgId: string): Promise<Organization | null> {
  const r = await getDb().prepare("SELECT * FROM organization WHERE org_id = ? AND deleted_at IS NULL").get(orgId) as OrgRow | undefined;
  return r
    ? { orgId: r.org_id, ownerId: r.owner_id, name: r.name, totalCapacityLimit: r.total_capacity_limit, createdAt: r.created_at }
    : null;
}

export async function insertOrganization(org: Organization): Promise<void> {
  await getDb()
    .prepare(
      `INSERT INTO organization (org_id, owner_id, name, total_capacity_limit, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(org.orgId, org.ownerId, org.name, org.totalCapacityLimit, org.createdAt);
}

export async function listOwnedOrgIds(userId: string): Promise<string[]> {
  const rows = await getDb().prepare("SELECT org_id FROM organization WHERE owner_id = ? AND deleted_at IS NULL").all(userId) as { org_id: string }[];
  return rows.map((r) => r.org_id);
}

export async function insertAdminPermission(permission: AdminPermission): Promise<void> {
  await getDb()
    .prepare(
      `INSERT INTO admin_permission (permission_id, user_id, queue_id, can_approve_entries, can_assign_roles,
         can_create_roles, can_create_links, can_override_messages, can_serve_entries, can_remove_entries)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      permission.permissionId, permission.userId, permission.queueId,
      +permission.canApproveEntries, +permission.canAssignRoles, +permission.canCreateRoles,
      +permission.canCreateLinks, +permission.canOverrideMessages,
      +(permission.canServeEntries ?? true), +(permission.canRemoveEntries ?? true)
    );
}

type PermissionRow = {
  permission_id: string;
  user_id: string;
  queue_id: string;
  can_approve_entries: number;
  can_assign_roles: number;
  can_create_roles: number;
  can_create_links: number;
  can_override_messages: number;
  can_serve_entries: number;
  can_remove_entries: number;
};

function toPermission(r: PermissionRow): AdminPermission {
  return {
    permissionId: r.permission_id,
    userId: r.user_id,
    queueId: r.queue_id,
    canApproveEntries: !!r.can_approve_entries,
    canAssignRoles: !!r.can_assign_roles,
    canCreateRoles: !!r.can_create_roles,
    canCreateLinks: !!r.can_create_links,
    canOverrideMessages: !!r.can_override_messages,
    canServeEntries: !!r.can_serve_entries,
    canRemoveEntries: !!r.can_remove_entries,
  };
}

export async function findAdminPermission(userId: string, queueId: string): Promise<AdminPermission | null> {
  const r = await getDb()
    .prepare("SELECT * FROM admin_permission WHERE user_id = ? AND queue_id = ?")
    .get(userId, queueId) as PermissionRow | undefined;
  return r ? toPermission(r) : null;
}

export type QueueAdmin = AdminPermission & { name: string; email: string };

// Everyone with admin permission on one queue, by name.
export async function listQueueAdmins(queueId: string): Promise<QueueAdmin[]> {
  const rows = await getDb()
    .prepare(
      `SELECT ap.*, p.full_name, c.email
       FROM admin_permission ap
       JOIN user_credentials c ON c.user_id = ap.user_id
       JOIN user_profile p ON p.user_id = ap.user_id
       WHERE ap.queue_id = ?
       ORDER BY p.full_name, ap.user_id`
    )
    .all(queueId) as (PermissionRow & { full_name: string; email: string })[];
  return rows.map((r) => ({ ...toPermission(r), name: r.full_name, email: r.email }));
}

export type AdminLineChanges = {
  canServeEntries?: boolean;
  canRemoveEntries?: boolean;
  canApproveEntries?: boolean;
  canAssignRoles?: boolean;
  canCreateRoles?: boolean;
};

export async function updateAdminLinePermissions(userId: string, queueId: string, changes: AdminLineChanges): Promise<AdminPermission | null> {
  const current = await findAdminPermission(userId, queueId);
  if (!current) return null;
  const next = { ...current, ...changes };
  // The database requires "assign roles" whenever "create roles" is on.
  if (changes.canCreateRoles === true) next.canAssignRoles = true;
  if (changes.canAssignRoles === false) next.canCreateRoles = false;
  await getDb()
    .prepare(
      `UPDATE admin_permission SET can_serve_entries = ?, can_remove_entries = ?, can_approve_entries = ?,
         can_assign_roles = ?, can_create_roles = ? WHERE user_id = ? AND queue_id = ?`
    )
    .run(
      +(next.canServeEntries ?? true),
      +(next.canRemoveEntries ?? true),
      +next.canApproveEntries,
      +next.canAssignRoles,
      +next.canCreateRoles,
      userId,
      queueId
    );
  return findAdminPermission(userId, queueId);
}

export async function deleteAdminPermission(userId: string, queueId: string): Promise<boolean> {
  return (await getDb().prepare("DELETE FROM admin_permission WHERE user_id = ? AND queue_id = ?").run(userId, queueId)).changes > 0;
}

export async function hasAdminPermission(userId: string, queueId: string): Promise<boolean> {
  return !!(await getDb()
    .prepare("SELECT 1 FROM admin_permission WHERE user_id = ? AND queue_id = ?")
    .get(userId, queueId));
}

export async function listAdminQueueIds(userId: string): Promise<string[]> {
  const rows = await getDb().prepare(
    "SELECT ap.queue_id FROM admin_permission ap JOIN queue q ON q.queue_id = ap.queue_id WHERE ap.user_id = ? AND q.deleted_at IS NULL"
  ).all(userId) as { queue_id: string }[];
  return rows.map((r) => r.queue_id);
}

export type OrganizationSummary = { orgId: string; name: string };

// Names for the given organizations, in org_id order. No ids means no rows.
export async function listOrganizationsByIds(orgIds: readonly string[]): Promise<OrganizationSummary[]> {
  if (orgIds.length === 0) return [];
  const rows = await getDb()
    .prepare(
      `SELECT org_id, name FROM organization WHERE org_id IN (${placeholders(orgIds)}) AND deleted_at IS NULL ORDER BY org_id`
    )
    .all(...orgIds) as { org_id: string; name: string }[];
  return rows.map((r) => ({ orgId: r.org_id, name: r.name }));
}

export type AdminQueueOrg = { orgId: string; name: string; queueId: string };

// The organizations behind the queues the user administers, one row per queue.
export async function listAdminQueueOrgs(userId: string): Promise<AdminQueueOrg[]> {
  const rows = await getDb()
    .prepare(
      `SELECT s.org_id, o.name, ap.queue_id
       FROM admin_permission ap
       JOIN queue q ON q.queue_id = ap.queue_id
       JOIN service s ON s.service_id = q.service_id
       JOIN organization o ON o.org_id = s.org_id
       WHERE ap.user_id = ? AND q.deleted_at IS NULL AND o.deleted_at IS NULL
       ORDER BY s.org_id, ap.queue_id`
    )
    .all(userId) as { org_id: string; name: string; queue_id: string }[];
  return rows.map((r) => ({ orgId: r.org_id, name: r.name, queueId: r.queue_id }));
}

// ---------------------------------------------------------------- services and queues
// The API shows a service and its queue as one object (Queue in types.ts).

type QueueRow = {
  queue_id: string;
  service_id: string;
  org_id: string;
  name: string;
  description: string;
  expected_duration_minutes: number;
  priority_level: Queue["priorityLevel"];
  status: "OPEN" | "CLOSED" | "INACTIVE";
  max_capacity: number;
  created_at: string;
  requires_approval: number;
};

const QUEUE_SELECT = `
  SELECT q.queue_id, q.service_id, s.org_id, s.name, s.description, s.expected_duration_minutes,
         s.priority_level, q.status, q.max_capacity, q.created_at, q.requires_approval
  FROM queue q JOIN service s ON s.service_id = q.service_id
  WHERE q.deleted_at IS NULL`; // deleted queues are kept in the database but never shown

function toQueue(r: QueueRow): Queue {
  return {
    queueId: r.queue_id,
    serviceId: r.service_id,
    orgId: r.org_id,
    name: r.name,
    description: r.description,
    expectedDurationMinutes: r.expected_duration_minutes,
    priorityLevel: r.priority_level,
    isActive: r.status !== "INACTIVE",
    isOpen: r.status === "OPEN",
    maxCapacity: r.max_capacity,
    createdAt: r.created_at,
    requiresApproval: !!r.requires_approval,
  };
}

function statusOf(q: Pick<Queue, "isActive" | "isOpen">): QueueRow["status"] {
  return !q.isActive ? "INACTIVE" : q.isOpen ? "OPEN" : "CLOSED";
}

export async function findQueue(queueId: string): Promise<Queue | null> {
  const r = await getDb().prepare(`${QUEUE_SELECT} AND q.queue_id = ?`).get(queueId) as QueueRow | undefined;
  return r ? toQueue(r) : null;
}

export async function listManagedQueues(userId: string): Promise<Queue[]> {
  const rows = await getDb().prepare(`
    SELECT DISTINCT q.queue_id
    FROM queue q
    JOIN service s ON s.service_id = q.service_id
    WHERE s.org_id IN (
      SELECT org_id
      FROM organization
      WHERE owner_id = ?
    )
    OR q.queue_id IN (
      SELECT queue_id
      FROM admin_permission
      WHERE user_id = ?
    )
  `).all(userId, userId) as { queue_id: string }[];

  const queues = await Promise.all(rows.map(({ queue_id }) => findQueue(queue_id)));
  return queues.filter((queue): queue is Queue => queue !== null);
}

export async function listQueues(options: { activeOnly?: boolean } = {}): Promise<Queue[]> {
  const where = options.activeOnly ? "AND q.status <> 'INACTIVE'" : "";
  const rows = await getDb().prepare(`${QUEUE_SELECT} ${where} ORDER BY q.created_at, q.queue_id`).all() as QueueRow[];
  return rows.map(toQueue);
}

// Creates the service row and its queue row together.
export async function insertQueue(queue: Queue): Promise<void> {
  const db = getDb();
  await db.transaction(async () => {
    await db.prepare(
      `INSERT INTO service (service_id, org_id, name, description, expected_duration_minutes, priority_level, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(queue.serviceId, queue.orgId, queue.name, queue.description, queue.expectedDurationMinutes, queue.priorityLevel, queue.createdAt);
    await db.prepare(
      "INSERT INTO queue (queue_id, service_id, status, max_capacity, created_at, requires_approval) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(queue.queueId, queue.serviceId, statusOf(queue), queue.maxCapacity, queue.createdAt, +(queue.requiresApproval ?? false));
  });
}

export type QueueChanges = Partial<
  Pick<Queue, "name" | "description" | "expectedDurationMinutes" | "priorityLevel" | "isOpen" | "isActive" | "maxCapacity" | "requiresApproval">
>;

// Changes only the fields that are given. Returns the updated queue, or null if there is no such queue.
export async function updateQueue(queueId: string, changes: QueueChanges): Promise<Queue | null> {
  const current = await findQueue(queueId);
  if (!current) return null;
  const next = { ...current, ...changes };
  const db = getDb();
  await db.transaction(async () => {
    await db.prepare(
      "UPDATE service SET name = ?, description = ?, expected_duration_minutes = ?, priority_level = ? WHERE service_id = ?"
    ).run(next.name, next.description, next.expectedDurationMinutes, next.priorityLevel, current.serviceId);
    await db.prepare("UPDATE queue SET status = ?, max_capacity = ?, requires_approval = ? WHERE queue_id = ?").run(
      statusOf(next), next.maxCapacity, +(next.requiresApproval ?? false), queueId
    );
  });
  return findQueue(queueId);
}

export async function getRoleWeights(queueId: string): Promise<Map<string, number>> {
  const rows = await getDb().prepare("SELECT role_id, priority_weight FROM custom_role WHERE queue_id = ?").all(queueId) as {
    role_id: string;
    priority_weight: number;
  }[];
  return new Map(rows.map((r) => [r.role_id, r.priority_weight]));
}

// ---------------------------------------------------------------- queue entries

type EntryRow = {
  entry_id: string;
  user_id: string;
  queue_id: string;
  joined_at: string;
  served_at: string | null;
  ended_at: string | null;
  status: EntryStatus;
  role_ids: string | null;
};

// role_ids comes along in the same query, so listing entries stays one round trip.
const ENTRY_SELECT = `
  SELECT e.entry_id, e.user_id, e.queue_id, e.joined_at, e.served_at, e.ended_at, e.status,
         (SELECT GROUP_CONCAT(er.role_id) FROM queue_entry_role er WHERE er.entry_id = e.entry_id) AS role_ids
  FROM queue_entry e`;

function toEntry(r: EntryRow): QueueEntry {
  return {
    entryId: r.entry_id,
    userId: r.user_id,
    queueId: r.queue_id,
    joinedAt: r.joined_at,
    servedAt: r.served_at,
    endedAt: r.ended_at,
    status: r.status,
    roleIds: r.role_ids ? r.role_ids.split(",").sort() : [],
  };
}

function placeholders(values: readonly unknown[]): string {
  return values.map(() => "?").join(", ");
}

export async function findEntry(entryId: string): Promise<QueueEntry | null> {
  const r = await getDb().prepare(`${ENTRY_SELECT} WHERE e.entry_id = ?`).get(entryId) as EntryRow | undefined;
  return r ? toEntry(r) : null;
}

export async function listEntriesByUser(userId: string, statuses: readonly EntryStatus[]): Promise<QueueEntry[]> {
  const rows = await getDb()
    .prepare(`${ENTRY_SELECT} WHERE e.user_id = ? AND e.status IN (${placeholders(statuses)}) ORDER BY e.joined_at, e.entry_id`)
    .all(userId, ...statuses) as EntryRow[];
  return rows.map(toEntry);
}

export async function listEntriesByQueue(queueId: string, statuses?: readonly EntryStatus[]): Promise<QueueEntry[]> {
  const filter = statuses ? ` AND e.status IN (${placeholders(statuses)})` : "";
  const rows = await getDb()
    .prepare(`${ENTRY_SELECT} WHERE e.queue_id = ?${filter} ORDER BY e.joined_at, e.entry_id`)
    .all(queueId, ...(statuses ?? [])) as EntryRow[];
  return rows.map(toEntry);
}

export async function findActiveEntry(userId: string, queueId: string, statuses: readonly EntryStatus[]): Promise<QueueEntry | null> {
  const r = await getDb()
    .prepare(`${ENTRY_SELECT} WHERE e.user_id = ? AND e.queue_id = ? AND e.status IN (${placeholders(statuses)}) LIMIT 1`)
    .get(userId, queueId, ...statuses) as EntryRow | undefined;
  return r ? toEntry(r) : null;
}

export async function countEntries(queueId: string, statuses: readonly EntryStatus[]): Promise<number> {
  const r = await getDb()
    .prepare(`SELECT COUNT(*) AS n FROM queue_entry WHERE queue_id = ? AND status IN (${placeholders(statuses)})`)
    .get(queueId, ...statuses) as { n: number };
  return Number(r.n);
}

// WAITING entries in the order they will be served. One query, ranked by WAITING_ORDER_SQL.
export async function listWaitingOrdered(queueId: string): Promise<QueueEntry[]> {
  const rows = await getDb()
    .prepare(
      `SELECT e.entry_id, e.user_id, e.queue_id, e.joined_at, e.served_at, e.ended_at, e.status,
              (SELECT GROUP_CONCAT(er.role_id) FROM queue_entry_role er WHERE er.entry_id = e.entry_id) AS role_ids
       FROM queue_entry e JOIN (${WAITING_ORDER_SQL}) r ON r.entry_id = e.entry_id
       ORDER BY r.rank`
    )
    .all(queueId) as EntryRow[];
  return rows.map(toEntry);
}

export async function insertEntry(entry: QueueEntry): Promise<void> {
  const db = getDb();
  await db.transaction(async () => {
    await db.prepare(
      "INSERT INTO queue_entry (entry_id, queue_id, user_id, joined_at, ended_at, status) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(entry.entryId, entry.queueId, entry.userId, entry.joinedAt, entry.endedAt, entry.status);
    const addRole = db.prepare("INSERT INTO queue_entry_role (entry_id, role_id) VALUES (?, ?)");
    for (const roleId of entry.roleIds) await addRole.run(entry.entryId, roleId);
    await refreshPositions(db, entry.queueId);
  });
}

// Sets the status (and the end time, for statuses that end the visit) and re-numbers the line.
export async function setEntryStatus(entryId: string, status: EntryStatus, endedAt: string | null = null): Promise<QueueEntry | null> {
  const db = getDb();
  const current = await findEntry(entryId);
  if (!current) return null;
  await db.transaction(async () => {
    await db.prepare(
      "UPDATE queue_entry SET status = ?, ended_at = ?, served_at = CASE WHEN ? = 'SERVING' THEN COALESCE(served_at, ?) ELSE served_at END WHERE entry_id = ?"
    ).run(status, endedAt, status, new Date().toISOString(), entryId);
    await refreshPositions(db, current.queueId);
  });
  return findEntry(entryId);
}

export async function getEntryPosition(entryId: string): Promise<number | null> {
  const r = await getDb().prepare("SELECT position FROM queue_entry WHERE entry_id = ?").get(entryId) as
    | { position: number | null }
    | undefined;
  return r?.position ?? null;
}

// Finishes whoever is being served and starts the first person in line. Both changes happen together.
// Returns what happened so the caller can answer the request.
export async function advanceQueue(queueId: string): Promise<{ completed: QueueEntry | null; serving: QueueEntry | null }> {
  const db = getDb();
  return await db.transaction(async () => {
    const now = new Date().toISOString();
    const current = (await listEntriesByQueue(queueId, ["SERVING"]))[0] ?? null;
    if (current) {
      await db.prepare("UPDATE queue_entry SET status = 'COMPLETED', ended_at = ? WHERE entry_id = ?").run(now, current.entryId);
    }
    const next = (await listWaitingOrdered(queueId))[0] ?? null;
    if (next) await db.prepare("UPDATE queue_entry SET status = 'SERVING', served_at = ? WHERE entry_id = ?").run(now, next.entryId);
    await refreshPositions(db, queueId);
    return {
      completed: current ? await findEntry(current.entryId) : null,
      serving: next ? await findEntry(next.entryId) : null,
    };
  });
}

// ---------------------------------------------------------------- notifications

type NotificationRow = {
  notification_id: string;
  user_id: string;
  entry_id: string | null;
  type: AppNotification["type"];
  message: string;
  status: "SENT" | "VIEWED";
  created_at: string;
};

function toNotification(r: NotificationRow): AppNotification {
  return {
    notificationId: r.notification_id,
    userId: r.user_id,
    entryId: r.entry_id,
    type: r.type,
    message: r.message,
    isRead: r.status === "VIEWED",
    createdAt: r.created_at,
  };
}

export async function listNotificationsForUser(userId: string): Promise<AppNotification[]> {
  const rows = await getDb()
    .prepare("SELECT * FROM notification WHERE user_id = ? ORDER BY created_at DESC, notification_id DESC")
    .all(userId) as NotificationRow[];
  return rows.map(toNotification);
}

export async function findNotification(userId: string, notificationId: string): Promise<AppNotification | null> {
  const r = await getDb()
    .prepare("SELECT * FROM notification WHERE notification_id = ? AND user_id = ?")
    .get(notificationId, userId) as NotificationRow | undefined;
  return r ? toNotification(r) : null;
}

export async function insertNotification(n: AppNotification): Promise<void> {
  await getDb()
    .prepare(
      `INSERT INTO notification (notification_id, user_id, entry_id, type, message, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(n.notificationId, n.userId, n.entryId, n.type, n.message, n.isRead ? "VIEWED" : "SENT", n.createdAt);
}

export async function setNotificationStatus(userId: string, notificationId: string, isRead: boolean): Promise<boolean> {
  const result = await getDb()
    .prepare("UPDATE notification SET status = ? WHERE notification_id = ? AND user_id = ?")
    .run(isRead ? "VIEWED" : "SENT", notificationId, userId);
  return result.changes > 0;
}

export async function markAllNotificationsViewed(userId: string): Promise<number> {
  return (await getDb().prepare("UPDATE notification SET status = 'VIEWED' WHERE user_id = ? AND status = 'SENT'").run(userId)).changes;
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  const r = await getDb()
    .prepare("SELECT COUNT(*) AS n FROM notification WHERE user_id = ? AND status = 'SENT'")
    .get(userId) as { n: number };
  return Number(r.n);
}

// ---------------------------------------------------------------- deleting a queue

const ACTIVE_ENTRY_STATUSES = "('PENDING_APPROVAL', 'WAITLISTED', 'WAITING', 'FIRST_IN_LINE', 'SERVING', 'VERIFIED')";

// "Deleting" a queue keeps every row (Jester's rule: no hard deletes) and only marks it:
// the queue gets deleted_at and is set inactive, people still in it are taken out (REMOVED),
// and its join links stop working. Returns the entries that were ended, so they can be told.
// Returns null when there is no such (undeleted) queue.
export async function softDeleteQueue(queueId: string, at: string): Promise<QueueEntry[] | null> {
  const queue = await findQueue(queueId);
  if (!queue) return null;
  const db = getDb();
  return await db.transaction(async () => {
    const ended = await listEntriesByQueue(queueId, [
      "PENDING_APPROVAL", "WAITLISTED", "WAITING", "FIRST_IN_LINE", "SERVING", "VERIFIED",
    ]);
    await db.prepare(
      `UPDATE queue_entry SET status = 'REMOVED', ended_at = ?, position = NULL
       WHERE queue_id = ? AND status IN ${ACTIVE_ENTRY_STATUSES}`
    ).run(at, queueId);
    await db.prepare("UPDATE join_link SET revoked_at = COALESCE(revoked_at, ?) WHERE queue_id = ?").run(at, queueId);
    await db.prepare("UPDATE queue SET deleted_at = ?, status = 'INACTIVE' WHERE queue_id = ?").run(at, queueId);
    return ended;
  });
}

// Marks an organization deleted, and every queue in it (see softDeleteQueue). Returns the ended
// entries with their queue names, or null when there is no such (undeleted) organization.
export async function softDeleteOrganization(
  orgId: string,
  at: string
): Promise<{ entry: QueueEntry; queueName: string }[] | null> {
  if (!(await findOrganization(orgId))) return null;
  const db = getDb();
  return await db.transaction(async () => {
    const queues = (await listQueues()).filter((q) => q.orgId === orgId);
    const ended: { entry: QueueEntry; queueName: string }[] = [];
    for (const queue of queues) {
      for (const entry of (await softDeleteQueue(queue.queueId, at)) ?? []) ended.push({ entry, queueName: queue.name });
    }
    await db.prepare("UPDATE organization SET deleted_at = ? WHERE org_id = ?").run(at, orgId);
    return ended;
  });
}

// ---------------------------------------------------------------- join links

export type JoinLink = {
  linkId: string;
  token: string;
  queueId: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string | null;
  maxUses: number | null;
  useCount: number;
  revokedAt: string | null;
};

type JoinLinkRow = {
  link_id: string;
  token: string;
  queue_id: string;
  created_by: string;
  created_at: string;
  expires_at: string | null;
  max_uses: number | null;
  use_count: number;
  revoked_at: string | null;
};

function toJoinLink(r: JoinLinkRow): JoinLink {
  return {
    linkId: r.link_id,
    token: r.token,
    queueId: r.queue_id,
    createdBy: r.created_by,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    maxUses: r.max_uses,
    useCount: r.use_count,
    revokedAt: r.revoked_at,
  };
}

export async function insertJoinLink(link: JoinLink): Promise<void> {
  await getDb()
    .prepare(
      `INSERT INTO join_link (link_id, token, queue_id, created_by, created_at, expires_at, max_uses, use_count, revoked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(link.linkId, link.token, link.queueId, link.createdBy, link.createdAt, link.expiresAt, link.maxUses, link.useCount, link.revokedAt);
}

export async function listJoinLinks(queueId: string): Promise<JoinLink[]> {
  const rows = await getDb()
    .prepare("SELECT * FROM join_link WHERE queue_id = ? ORDER BY created_at DESC, link_id")
    .all(queueId) as JoinLinkRow[];
  return rows.map(toJoinLink);
}

export async function findJoinLinkByToken(token: string): Promise<JoinLink | null> {
  const r = await getDb().prepare("SELECT * FROM join_link WHERE token = ?").get(token) as JoinLinkRow | undefined;
  return r ? toJoinLink(r) : null;
}

export async function findJoinLink(linkId: string): Promise<JoinLink | null> {
  const r = await getDb().prepare("SELECT * FROM join_link WHERE link_id = ?").get(linkId) as JoinLinkRow | undefined;
  return r ? toJoinLink(r) : null;
}

export async function revokeJoinLink(linkId: string, at: string): Promise<void> {
  await getDb().prepare("UPDATE join_link SET revoked_at = COALESCE(revoked_at, ?) WHERE link_id = ?").run(at, linkId);
}

// Counts one use, but only while the link still has uses left. Returns false if it was used up.
export async function countJoinLinkUse(linkId: string): Promise<boolean> {
  return (
    (await getDb()
      .prepare("UPDATE join_link SET use_count = use_count + 1 WHERE link_id = ? AND (max_uses IS NULL OR use_count < max_uses)")
      .run(linkId)).changes > 0
  );
}

// ---------------------------------------------------------------- priority roles

export async function insertCustomRole(role: CustomRole): Promise<void> {
  await getDb()
    .prepare("INSERT INTO custom_role (role_id, queue_id, name, priority_weight) VALUES (?, ?, ?, ?)")
    .run(role.roleId, role.queueId, role.name, role.priorityWeight);
}

export async function listCustomRoles(queueId: string): Promise<CustomRole[]> {
  const rows = await getDb()
    .prepare("SELECT role_id, queue_id, name, priority_weight FROM custom_role WHERE queue_id = ? ORDER BY priority_weight DESC, name")
    .all(queueId) as { role_id: string; queue_id: string; name: string; priority_weight: number }[];
  return rows.map((r) => ({ roleId: r.role_id, queueId: r.queue_id, name: r.name, priorityWeight: r.priority_weight }));
}

export async function findCustomRole(roleId: string): Promise<CustomRole | null> {
  const r = await getDb()
    .prepare("SELECT role_id, queue_id, name, priority_weight FROM custom_role WHERE role_id = ?")
    .get(roleId) as { role_id: string; queue_id: string; name: string; priority_weight: number } | undefined;
  return r ? { roleId: r.role_id, queueId: r.queue_id, name: r.name, priorityWeight: r.priority_weight } : null;
}

export async function updateCustomRole(roleId: string, changes: { name?: string; priorityWeight?: number }): Promise<CustomRole | null> {
  const current = await findCustomRole(roleId);
  if (!current) return null;
  const db = getDb();
  await db.transaction(async () => {
    await db.prepare("UPDATE custom_role SET name = ?, priority_weight = ? WHERE role_id = ?").run(
      changes.name ?? current.name,
      changes.priorityWeight ?? current.priorityWeight,
      roleId
    );
    await refreshPositions(db, current.queueId);
  });
  return findCustomRole(roleId);
}

export async function deleteCustomRole(roleId: string): Promise<boolean> {
  const current = await findCustomRole(roleId);
  if (!current) return false;
  const db = getDb();
  await db.transaction(async () => {
    await db.prepare("DELETE FROM queue_entry_role WHERE role_id = ?").run(roleId);
    await db.prepare("DELETE FROM custom_role WHERE role_id = ?").run(roleId);
    await refreshPositions(db, current.queueId);
  });
  return true;
}

// Replaces the roles on one entry and re-numbers the line.
export async function setEntryRoles(entryId: string, roleIds: readonly string[]): Promise<QueueEntry | null> {
  const entry = await findEntry(entryId);
  if (!entry) return null;
  const db = getDb();
  await db.transaction(async () => {
    await db.prepare("DELETE FROM queue_entry_role WHERE entry_id = ?").run(entryId);
    const add = db.prepare("INSERT INTO queue_entry_role (entry_id, role_id) VALUES (?, ?)");
    for (const roleId of roleIds) await add.run(entryId, roleId);
    await refreshPositions(db, entry.queueId);
  });
  return findEntry(entryId);
}

// ---------------------------------------------------------------- assistant

export async function countAssistantTurns(userId: string, since: string): Promise<number> {
  const row = await getDb().prepare(
    "SELECT COUNT(*) AS n FROM assistant_turn WHERE user_id = ? AND created_at >= ?"
  ).get(userId, since) as { n: number };
  return row.n;
}

export async function insertAssistantTurn(userId: string, turnId: string, createdAt: string): Promise<void> {
  await getDb().prepare("INSERT INTO assistant_turn (turn_id, user_id, created_at) VALUES (?, ?, ?)")
    .run(turnId, userId, createdAt);
}

export async function deleteAssistantTurnsBefore(before: string): Promise<void> {
  await getDb().prepare("DELETE FROM assistant_turn WHERE created_at < ?").run(before);
}

export type AssistantFeedbackRow = {
  feedbackId: string; userId: string; question: string; answer: string;
  helpful: boolean; screen: string; createdAt: string;
};

export async function insertAssistantFeedback(row: AssistantFeedbackRow): Promise<void> {
  await getDb().prepare(
    "INSERT INTO assistant_feedback (feedback_id, user_id, question, answer, helpful, screen, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(row.feedbackId, row.userId, row.question, row.answer, row.helpful ? 1 : 0, row.screen, row.createdAt);
}
