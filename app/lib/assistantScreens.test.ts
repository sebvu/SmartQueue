import { describe, expect, it } from "vitest";
import { contextScreen, defaultSuggestions, screenFromPath } from "./assistantScreens";

describe("assistant screens", () => {
  it.each([
    ["/user-dashboard", "dashboard"], ["/join-queue", "join"], ["/queue-status", "status"],
    ["/notifications", "notifications"], ["/history", "history"], ["/profile", "profile"],
    ["/reports", "reports"], ["/admin-dashboard", "admin"], ["/join-link/abc", "join_link"],
    ["/queue-assistant", "assistant"], ["/wat", "other"],
  ])("maps %s to %s", (path, screen) => expect(screenFromPath(path)).toBe(screen));

  it("reuses the last real screen on the assistant page", () => {
    expect(contextScreen("assistant", "status")).toBe("status");
    expect(contextScreen("join", "status")).toBe("join");
  });

  it("returns a fresh suggestion array each time", () => {
    const first = defaultSuggestions("status");
    first.push("mutated");

    expect(defaultSuggestions("status")).not.toContain("mutated");
  });
});