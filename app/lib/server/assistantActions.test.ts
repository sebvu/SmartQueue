import { beforeEach, describe, expect, it } from "vitest";
import { REPORT_TYPES, type AssistantAction } from "@/app/lib/assistantTypes";
import { createSession } from "./auth";
import type { AssistantContext } from "./assistant/context";
import {
  clientActions,
  executeActions,
  followUps,
  normalizeAction,
  resolveActions,
  type ActionOutcome,
} from "./assistant/actions";
import { buildAssistantContext } from "./assistant/context";
import * as repo from "./repo";
import { TITLES } from "./reportService";
import { resetStore } from "./store";
import type { QueueEntry } from "./types";

const request = async (userId: string) =>
  new Request("http://x/api", {
    method: "POST",
    headers: { authorization: `Bearer ${await createSession(userId)}` },
  });

const user = async (userId: string) => (await repo.findUserById(userId))!;

function pending(entryId: string, userId: string, joinedAt: string): QueueEntry {
  return {
    entryId,
    userId,
    queueId: "q1",
    joinedAt,
    endedAt: null,
    status: "PENDING_APPROVAL",
    roleIds: [],
  };
}

// Moves a queue to the front of the list so its index is stable for the test.
function withQueueFirst(context: AssistantContext, queueId: string): AssistantContext {
  const target = context.openQueues.find((queue) => queue.queueId === queueId)!;
  return {
    ...context,
    openQueues: [
      { ...target, index: 0 },
      ...context.openQueues.filter((queue) => queue.queueId !== queueId).map((queue, index) => ({
        ...queue,
        index: index + 1,
      })),
    ],
  };
}

beforeEach(async () => {
  await resetStore();
});

describe("resolveActions", () => {
  it("drops an out-of-range index and a duplicate action", async () => {
    const context = await buildAssistantContext(await user("u3"), "join");

    expect(resolveActions([{ type: "join", queueIndex: 99 }], context)).toEqual([]);
    const duplicate = resolveActions(
      [
        { type: "join", queueIndex: 0 },
        { type: "join", queueIndex: 0 },
      ],
      context
    );
    expect(duplicate).toEqual([{ type: "join", queueId: context.openQueues[0].queueId }]);
  });

  it("caps three actions", async () => {
    const context = await buildAssistantContext(await user("u3"), "join");

    const resolved = resolveActions(
      [0, 1, 2, 3].map((queueIndex) => ({ type: "join" as const, queueIndex })),
      context
    );

    expect(resolved).toHaveLength(3);
    expect(resolved.every((action) => action.type === "join")).toBe(true);
  });

  it("keeps only the first decision for one approval", async () => {
    await repo.insertEntry(pending("ap-both", "u10", "2026-10-05T12:00:00"));
    const context = await buildAssistantContext(await user("u1"), "admin");
    const index = context.approvals.findIndex((approval) => approval.entryId === "ap-both");

    expect(
      resolveActions(
        [
          { type: "approve", approvalIndex: index },
          { type: "decline", approvalIndex: index },
        ],
        context
      )
    ).toEqual([{ type: "approve", queueId: "q1", entryId: "ap-both" }]);
  });
});

describe("normalizeAction", () => {
  it("normalizes a clicked action back to a bounded action", async () => {
    const context = await buildAssistantContext(await user("u3"), "status");

    expect(normalizeAction({ type: "leave", queueId: "q6" }, context)).toEqual({
      type: "leave",
      queueId: "q6",
    });
    expect(normalizeAction({ type: "leave", queueId: "nope" }, context)).toBeNull();
    expect(normalizeAction({ type: "mark_read_all" }, context)).toEqual({ type: "mark_read_all" });
  });

  it("rejects joins to closed and full queues", async () => {
    const open = await buildAssistantContext(await user("u3"), "join");
    const closedIndex = open.openQueues.findIndex((queue) => queue.queueId === "q7");
    expect(closedIndex).toBeGreaterThanOrEqual(0);
    expect(resolveActions([{ type: "join", queueIndex: closedIndex }], open)).toEqual([]);
    expect(normalizeAction({ type: "join", queueId: "q7" }, open)).toBeNull();

    await repo.updateQueue("q1", { maxCapacity: 5 });
    const full = await buildAssistantContext(await user("u3"), "join");
    const fullIndex = full.openQueues.findIndex((queue) => queue.queueId === "q1");
    expect(full.openQueues[fullIndex].isFull).toBe(true);
    expect(resolveActions([{ type: "join", queueIndex: fullIndex }], full)).toEqual([]);
    expect(normalizeAction({ type: "join", queueId: "q1" }, full)).toBeNull();
  });

  it("requires a known approval entry when normalizing", async () => {
    await repo.insertEntry(pending("ap-normalize", "u10", "2026-10-05T12:00:00"));
    const context = await buildAssistantContext(await user("u1"), "admin");

    expect(
      normalizeAction({ type: "approve", queueId: "q1", entryId: "ap-normalize" }, context)
    ).not.toBeNull();
    expect(normalizeAction({ type: "approve", queueId: "q1", entryId: "" }, context)).toBeNull();
    expect(normalizeAction({ type: "decline", queueId: "q1", entryId: "nope" }, context)).toBeNull();
  });

  it("drops an unknown download format", async () => {
    const context = await buildAssistantContext(await user("u2"), "reports");
    const bad = { type: "download_report" as const, report: "summary" as const, format: "xml" as "csv" };

    expect(normalizeAction(bad, context)).toBeNull();
    expect(resolveActions([bad], context)).toEqual([]);
  });
});

describe("clientActions", () => {
  it("turns go and download actions into labelled chips", async () => {
    const context = await buildAssistantContext(await user("u2"), "reports");
    const actions: AssistantAction[] = [
      { type: "go", screen: "reports" },
      { type: "download_report", report: "summary", format: "csv" },
      { type: "refresh" },
    ];

    const chips = clientActions(actions, context);

    expect(chips.map((chip) => chip.label)).toEqual([
      "Open Reports",
      "Download Usage summary csv",
      "Refresh",
    ]);
    expect(chips.every((chip) => chip.tone === "ghost")).toBe(true);
  });

  it("uses context report types and shared titles for download chips", async () => {
    const context = await buildAssistantContext(await user("u2"), "reports");
    const narrowed = { ...context, reportTypes: ["summary" as const] };
    const actions: AssistantAction[] = REPORT_TYPES.map((report) => ({
      type: "download_report",
      report,
      format: "csv",
    }));

    expect(normalizeAction({ type: "download_report", report: "history", format: "csv" }, narrowed)).toBeNull();
    expect(
      normalizeAction({ type: "download_report", report: "summary", format: "csv" }, narrowed)
    ).not.toBeNull();
    expect(clientActions(actions, context).map((chip) => chip.label)).toEqual(
      REPORT_TYPES.map((report) => `Download ${TITLES[report].title} csv`)
    );
    expect(clientActions(actions, narrowed).map((chip) => chip.label)).toEqual([
      `Download ${TITLES.summary.title} csv`,
    ]);
    expect(TITLES.users.title).toBe("Users and their queue participation");
  });
});

describe("followUps", () => {
  it("dedupes chips for repeated outcomes", async () => {
    const context = await buildAssistantContext(await user("u3"), "admin");
    const outcomes: ActionOutcome[] = [
      { action: { type: "decline", queueId: "q1", entryId: "a" }, ok: true, message: "one" },
      { action: { type: "decline", queueId: "q1", entryId: "b" }, ok: true, message: "two" },
    ];

    expect(followUps(outcomes, context)).toEqual([
      { type: "go", screen: "admin", label: "Open admin", tone: "ghost" },
    ]);
  });
});

describe("executeActions", () => {
  it("joins the indexed queue and offers leave as the follow-up", async () => {
    const context = withQueueFirst(await buildAssistantContext(await user("u3"), "join"), "q2");
    const actions = resolveActions([{ type: "join", queueIndex: 0 }], context);

    const outcomes = await executeActions(await request("u3"), await user("u3"), actions, context);

    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].ok).toBe(true);
    expect(outcomes[0].message).toBe("Joined Financial Aid.");
    expect((await repo.findActiveEntry("u3", "q2", ["WAITING"]))?.status).toBe("WAITING");
    expect(followUps(outcomes, context)).toEqual([
      { type: "leave", queueId: "q2", label: "Undo join", tone: "ghost" },
    ]);
  });

  it("leaves the indexed entry and offers rejoin", async () => {
    const context = await buildAssistantContext(await user("u3"), "status");
    const queueIndex = context.openQueues.findIndex((queue) => queue.queueId === "q6");

    const actions = resolveActions([{ type: "leave", queueIndex }], context);
    expect(actions).toEqual([{ type: "leave", queueId: "q6" }]);
    const outcomes = await executeActions(await request("u3"), await user("u3"), actions, context);

    expect(outcomes[0].ok).toBe(true);
    expect(outcomes[0].message).toBe("Left Equipment Checkout.");
    expect((await repo.findEntry("e15"))?.status).toBe("CANCELLED");
    expect(followUps(outcomes, context)).toEqual([
      { type: "join", queueId: "q6", label: "Rejoin", tone: "primary" },
    ]);
  });

  it("approves and declines only with permission", async () => {
    await repo.insertEntry(pending("ap-ok", "u10", "2026-10-05T12:00:00"));
    await repo.insertEntry(pending("ap-no", "u6", "2026-10-05T12:01:00"));
    const ownerContext = await buildAssistantContext(await user("u1"), "admin");
    const ownerActions = resolveActions(
      [
        { type: "approve", approvalIndex: 0 },
        { type: "decline", approvalIndex: 1 },
      ],
      ownerContext
    );

    const ownerOutcomes = await executeActions(
      await request("u1"),
      await user("u1"),
      ownerActions,
      ownerContext
    );

    expect(ownerOutcomes.map((outcome) => outcome.ok)).toEqual([true, true]);
    expect(ownerOutcomes[0].message).toBe("Approved Riley Student for General Advising.");
    expect(ownerOutcomes[1].message).toBe("Declined Priya Patel for General Advising.");
    expect((await repo.findEntry("ap-ok"))?.status).toBe("WAITING");
    expect((await repo.findEntry("ap-no"))?.status).toBe("REMOVED");

    await repo.insertEntry(pending("ap-denied-1", "u7", "2026-10-05T12:02:00"));
    await repo.insertEntry(pending("ap-denied-2", "u2", "2026-10-05T12:03:00"));
    const adminContext = await buildAssistantContext(await user("u2"), "admin");
    const adminActions = resolveActions(
      [
        { type: "approve", approvalIndex: 0 },
        { type: "decline", approvalIndex: 1 },
      ],
      adminContext
    );
    await repo.updateAdminLinePermissions("u2", "q1", { canApproveEntries: false });

    const adminOutcomes = await executeActions(
      await request("u2"),
      await user("u2"),
      adminActions,
      adminContext
    );

    expect(adminOutcomes.map((outcome) => outcome.ok)).toEqual([false, false]);
    expect(adminOutcomes[0].message).toContain("permission");
    expect(adminOutcomes[1].message).toContain("permission");
    expect((await repo.findEntry("ap-denied-1"))?.status).toBe("PENDING_APPROVAL");
    expect((await repo.findEntry("ap-denied-2"))?.status).toBe("PENDING_APPROVAL");
  });

  it("restores an approved person to pending and refuses without approve permission", async () => {
    await repo.insertEntry(pending("ap-restore", "u10", "2026-10-05T12:00:00"));
    const context = await buildAssistantContext(await user("u1"), "admin");
    const action = resolveActions([{ type: "approve", approvalIndex: 0 }], context)[0];
    const owner = await request("u1");

    const approved = await executeActions(owner, await user("u1"), [action], context);
    expect(approved[0].ok).toBe(true);

    const restore: AssistantAction = {
      type: "restore",
      queueId: "q1",
      entryId: "ap-restore",
      personName: "Wrong Name",
    };
    const restored = await executeActions(owner, await user("u1"), [restore], context);

    expect(restored[0]).toMatchObject({ ok: true, message: "Moved Riley Student back to awaiting approval." });
    expect((await repo.findEntry("ap-restore"))?.status).toBe("PENDING_APPROVAL");

    await repo.insertEntry({
      entryId: "e-restore-first",
      userId: "u6",
      queueId: "q1",
      joinedAt: "2026-10-05T12:04:00",
      endedAt: null,
      status: "FIRST_IN_LINE",
      roleIds: [],
    });
    const first = await executeActions(
      owner,
      await user("u1"),
      [{ type: "restore", queueId: "q1", entryId: "e-restore-first", personName: "Priya Patel" }],
      context
    );
    expect(first[0].ok).toBe(true);
    expect((await repo.findEntry("e-restore-first"))?.status).toBe("PENDING_APPROVAL");

    await repo.insertEntry({
      entryId: "e-restore-deny",
      userId: "u7",
      queueId: "q1",
      joinedAt: "2026-10-05T12:05:00",
      endedAt: null,
      status: "WAITING",
      roleIds: [],
    });
    await repo.updateAdminLinePermissions("u2", "q1", { canApproveEntries: false });

    const denied = await executeActions(
      await request("u2"),
      await user("u2"),
      [{ type: "restore", queueId: "q1", entryId: "e-restore-deny", personName: "Marcus Admin" }],
      context
    );

    expect(denied[0].ok).toBe(false);
    expect(denied[0].message).toContain("permission");
    expect((await repo.findEntry("e-restore-deny"))?.status).toBe("WAITING");
  });

  it("checks restore permission before the entry status", async () => {
    await repo.insertEntry({
      entryId: "e-restore-notwaiting",
      userId: "u7",
      queueId: "q1",
      joinedAt: "2026-10-05T12:06:00",
      endedAt: "2026-10-05T12:30:00",
      status: "REMOVED",
      roleIds: [],
    });
    await repo.updateAdminLinePermissions("u2", "q1", { canApproveEntries: false });
    const context = await buildAssistantContext(await user("u2"), "admin");

    const outcomes = await executeActions(
      await request("u2"),
      await user("u2"),
      [{ type: "restore", queueId: "q1", entryId: "e-restore-notwaiting", personName: "Marcus Admin" }],
      context
    );

    expect(outcomes[0].ok).toBe(false);
    expect(outcomes[0].message).toContain("permission");
    expect(outcomes[0].message).not.toContain("not waiting");
    expect((await repo.findEntry("e-restore-notwaiting"))?.status).toBe("REMOVED");
  });

  it("executes a duplicated action once", async () => {
    const context = await buildAssistantContext(await user("u3"), "status");
    const action: AssistantAction = { type: "leave", queueId: "q6" };

    const outcomes = await executeActions(
      await request("u3"),
      await user("u3"),
      [action, action],
      context
    );

    expect(outcomes).toHaveLength(1);
    expect(outcomes[0].ok).toBe(true);
    expect((await repo.findEntry("e15"))?.status).toBe("CANCELLED");
  });

  it("turns a stale action into an error outcome without throwing", async () => {
    const context = await buildAssistantContext(await user("u3"), "status");

    const outcomes = await executeActions(
      await request("u3"),
      await user("u3"),
      [{ type: "leave", queueId: "q5" }],
      context
    );

    expect(outcomes).toEqual([
      {
        action: { type: "leave", queueId: "q5" },
        ok: false,
        message: "You are not in this queue.",
      },
    ]);
    expect(followUps(outcomes, context)).toEqual([]);
  });
});