import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/me/queue-assistant/route";
import { createSession } from "./auth";
import { advanceQueue } from "./repo";
import { resetStore } from "./store";

async function ask(question: string, userId?: string, screen?: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (userId) headers.Authorization = "Bearer " + (await createSession(userId));
  return POST(new Request("http://localhost/api/me/queue-assistant", {
    method: "POST",
    headers,
    body: JSON.stringify({ question, screen }),
  }));
}

beforeEach(async () => {
  await resetStore();
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("GEMINI_MODEL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("queue assistant", () => {
  it("requires sign-in and rejects a blank or oversized question", async () => {
    expect((await ask("What’s my queue status?")).status).toBe(401);
    expect((await ask("   ", "u3")).status).toBe(400);
    expect((await ask("a".repeat(401), "u3")).status).toBe(400);
  });

  it("answers with current data for the signed-in user", async () => {
    const before = await (await ask("What’s my queue status?", "u3")).json();
    expect(before.data).toMatchObject({ source: "basic", answer: expect.stringContaining("Equipment Checkout") });
    expect(before.data.answer).toContain("You’re #2 in line.");

    await advanceQueue("q6");
    await advanceQueue("q6");
    const after = await (await ask("Is it my turn?", "u3")).json();
    expect(after.data.answer).toContain("Equipment Checkout: It’s your turn now.");
    const anotherUser = await (await ask("What’s my queue status?", "u2")).json();
    expect(anotherUser.data.answer).toContain("not currently in a queue");
  });

  it("uses the model as a classifier and sends only the question as input", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const fetchModel = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: "position" }] } }],
    }));
    vi.stubGlobal("fetch", fetchModel);

    const question = "Give me the number next to my name.";
    const response = await ask(question, "u3");
    expect((await response.json()).data).toMatchObject({
      source: "ai",
      answer: expect.stringContaining("You’re #2 in line."),
    });
    expect(fetchModel).toHaveBeenCalledOnce();
    const [url, options] = fetchModel.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent");
    expect(new Headers(options?.headers).get("x-goog-api-key")).toBe("test-key");
    const body = String(options?.body);
    expect(JSON.parse(body)).toMatchObject({ contents: [{ role: "user", parts: [{ text: question }] }] });
    expect(body).not.toContain("test-key");
    expect(body).not.toContain("Equipment Checkout");
    expect(body).not.toContain("sam@example.com");
  });

  it("answers common questions when the model is unavailable", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 429 })));
    const response = await ask("How long is the wait?", "u3");
    expect((await response.json()).data).toMatchObject({
      source: "basic",
      answer: expect.stringContaining("Estimated wait:"),
    });
  });

  it.each([
    ["How do I get started?", "/join-queue", "Choose a service"],
    ["Why can’t I join a queue?", "/join-queue", "closed or full"],
    ["My queue status isn’t updating", "/queue-status", "Refresh queue status"],
    ["Where are my past visits?", "/history", "past queue visits"],
    ["Where can I view my profile?", "/profile", "see your username"],
    ["Where can I find my notifications?", "/notifications", "Mark all as read"],
  ])("offers app guidance for %s without an API key", async (question, href, expected) => {
    const response = await ask(question, "u3");
    expect((await response.json()).data).toMatchObject({
      source: "basic",
      answer: expect.stringContaining(expected),
      link: { href },
    });
  });

  it("asks for more detail if it cannot identify a screen or action", async () => {
    const response = await ask("This is confusing.", "u3");
    expect((await response.json()).data).toMatchObject({
      answer: expect.stringContaining("which screen you’re on"),
      link: null,
    });
  });

  it("guides an admin around Reports and remembers the screen for a follow-up", async () => {
    const first = (await (await ask("I am on reports", "u2")).json()).data;
    expect(first).toMatchObject({
      answer: expect.stringContaining("choose a report type"),
      link: { href: "/reports" },
      screen: "reports",
    });

    const followUp = (await (await ask("How do I download it?", "u2", first.screen)).json()).data;
    expect(followUp).toMatchObject({
      answer: expect.stringContaining("Download PDF"),
      link: { href: "/reports" },
      screen: "reports",
    });

    const newTopic = (await (await ask("Where are my notifications?", "u2", first.screen)).json()).data;
    expect(newTopic).toMatchObject({ link: { href: "/notifications" }, screen: "notifications" });
  });

  it("does not grant Reports access through conversation context", async () => {
    const response = await ask("How do I download it?", "u3", "reports");
    expect((await response.json()).data).toMatchObject({
      answer: expect.stringContaining("queue admins and organization owners"),
      link: null,
    });
    expect((await ask("How do I download it?", "u2", "somewhere-else")).status).toBe(400);
  });
});