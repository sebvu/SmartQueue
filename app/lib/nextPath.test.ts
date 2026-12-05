import { describe, expect, it } from "vitest";
import { sanitizeNext } from "./nextPath";

describe("sanitizeNext", () => {
  it.each([
    ["//evil.com", "/user-dashboard"],
    ["/\\evil.com", "/user-dashboard"],
    ["https://evil.com", "/user-dashboard"],
    [[], "/user-dashboard"],
    [undefined, "/user-dashboard"],
    ["/history", "/history"],
    ["/history?x=1", "/history?x=1"],
    [["/profile", "/history"], "/profile"],
  ])("turns %j into %s", (raw, expected) => {
    expect(sanitizeNext(raw)).toBe(expected);
  });
});