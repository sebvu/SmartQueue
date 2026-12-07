import { describe, expect, it } from "vitest";
import { visibleSuggestions } from "./assistantSuggestions";

describe("visibleSuggestions", () => {
  it("drops only the approval prompt for non-staff and keeps the rest", () => {
    const suggestions = ["What needs approval?", "Download today's summary", "How full are my queues?"];

    expect(visibleSuggestions(false, suggestions)).toEqual([
      "Download today's summary",
      "How full are my queues?",
    ]);
  });

  it("keeps every prompt for staff", () => {
    const suggestions = ["What needs approval?", "Download today's summary"];

    expect(visibleSuggestions(true, suggestions)).toBe(suggestions);
  });
});