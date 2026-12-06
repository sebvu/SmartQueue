import { describe, expect, it } from "vitest";
import { parseAuthMode } from "./authMode";

describe("parseAuthMode", () => {
  it.each([
    [undefined, "login"],
    ["login", "login"],
    ["register", "register"],
    ["signup", "login"],
    [[], "login"],
    [["register", "login"], "register"],
  ])("turns %j into %s", (raw, expected) => {
    expect(parseAuthMode(raw)).toBe(expected);
  });
});