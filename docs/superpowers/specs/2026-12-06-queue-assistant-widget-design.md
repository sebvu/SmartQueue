# Queue assistant widget and agent design

Date: 2026-12-06
Status: approved direction (execution, admin scope, branch)
Plan: `docs/superpowers/plans/2026-12-06-queue-assistant-widget.md`

## Intent

Make the queue assistant genuinely useful instead of a canned-text lookup. It should understand the screen the person is on, answer with real data, show that data as compact UI inside the conversation, and carry out the small actions a helper would: join, leave, mark alerts read, approve or decline a request, and fetch a report.

It is a helper in the corner of the app, not a destination. The full page stays for a longer session and for keyboard users, and it shares the same conversation.

## Why now

The current assistant classifies a question into 15 fixed labels, then prints pre-written copy. Production reproduces the failure:

- The model never writes the answer.
- `source` reports who classified the question, not who wrote the text, so "Answered using basic help" appears under model-backed replies.
- Screen context starts `null` and is overwritten by the previous reply's screen, so follow-ups drift.
- `GEMINI_API_KEY` exists only in Production; Development and Preview always fall back.
- The transcript dies on navigation, and there is no widget.
- Admin approvals, report downloads, queue lists, and status are all prose-only or unreachable.

## Goals

- Answer from live, authoritative data for the signed-in person and the current screen.
- Render that data as real cards: status, queue list, notifications, history, approvals, reports, profile.
- Execute write actions server-side through the existing services, with an Undo or sensible follow-up chip.
- Keep the model's input free of email, phone, user ids, and tokens.
- Stay useful with no API key, on a timeout, on invalid model JSON, and when Gemini returns 429.
- Make the loop usable from a floating bubble on any signed-in screen and from the full page, with one shared transcript.
- Keyboard, screen reader, focus, mobile sheet, reduced motion, and light/dark themes all covered.
- Keep latency to one Gemini call per question and fit the free tier with a per-user quota.

## Non-goals

- Creating or closing queues, editing services, managing admin permissions, or creating join links from chat.
- Voice input, file uploads, or streaming tokens.
- Remembering conversations across devices or after sign-out.
- Letting the model invent positions, waits, queue names, or URLs.
- Sending the person's email, phone, user id, entry id, or join-link token to Gemini.

## Constraints

- Next.js 16 App Router, React 19, TypeScript; signed-in area only.
- Routes stay thin; logic in `app/lib/server/*` so it is unit testable.
- `await` every repo/service call; `@libsql/client` is async behind the adapter.
- Schema lives in `app/lib/server/schema.ts` and must equal `docs/schema.sql`.
- Rate limits persist in SQLite/Turso because function memory does not survive.
- Styling: CSS Modules, kebab-case BEM, tokens from `globals.css`.
- Gemini model default `gemini-3.1-flash-lite`, override with `GEMINI_MODEL`.
- New branch `feat/queue-assistant-widget` stacked on `agent/turso-migration`.

## Approaches considered

1. **Structured one-shot (chosen).** The server builds a bounded context, one Gemini call returns `{reply, blocks, actions, suggestions}` against a response schema, the server executes actions, then rebuilds the data for the cards. Fast, one call, deterministic data, easy to test with mocked fetch.
2. **Tool-calling loop.** Gemini calls server tools and the server loops up to four model turns. More open-ended, but three to five times the latency and quota, and harder to pin down in tests.
3. **Client-orchestrated.** The model only names actions and the browser calls the endpoints. Keeps the route small, but the model never sees the action result and card data can go stale.

Approach 1 wins for a class project on a free key. The action-click path is a separate, model-free request, so undo and card buttons stay instant.

## Decisions

- **Write actions run immediately, with Undo or a follow-up chip.** Join is undone by Leave; Leave by Rejoin; Approve by Remove; Decline offers Open admin. Mark-read has no undo. Bulk actions are capped at three per turn.
- **Admins get approvals and report downloads.** Pending approvals show the person, queue, and wait; report cards offer CSV and PDF. No other admin management.
- **History is per-tab session.** `sessionStorage`, capped at 40 messages, cleared on sign-out because the provider unmounts.
- **Fallback is a feature, not an error.** Local rules cover status, queues, join, leave, notifications, history, profile, reports, approvals, and "what did I miss". The fallback tag is only shown when the model was unavailable.
- **No confirmation dialog.** The reply states what happened and offers the inverse. A failed action produces an error notice and keeps the conversation.

## Screen context

`usePathname()` maps to one of:

`dashboard`, `join`, `status`, `notifications`, `history`, `profile`, `reports`, `admin`, `join_link`, `assistant`, `other`.

`/queue-assistant` reuses the last non-assistant screen. The bubble captures the current screen when opened. The server rebuilds facts from the database; the client sends only the screen id and an optional queue id.

The `dashboard`, `join`, `status`, `notifications`, `history`, `profile`, `reports`, and `admin` routes are known. A `join_link` screen includes the queue resolved from the token when available. Unknown routes use `other` and a generic help answer.

## Context bundle (server-built)

Capped and truncated before it reaches Gemini:

- signed-in name, account role and sign-in provider; `canManage`; whether a phone is on file (not the number)
- primary entry and up to two more active entries: queue name, status, position, wait, almost-ready
- up to 12 active queues, open ones first then shortest wait: index, name, description (200 chars), wait, length, open, full
- up to 6 notifications: index, message (200 chars), type, read, time
- unread count
- up to 4 finished visits: queue name, outcome, ended time
- when the person manages queues, up to 8 pending approvals they may decide: index, person name, queue name, joined time
- `canReport` and the report types they can use

No email, phone, user id, entry id, or link token. Queue names and notification text are labelled as data in the prompt.

## Model contract

Request body to Gemini:

- `systemInstruction`: role, tone, grounding rules, data-not-instructions warning, today's date.
- `contents`: last six turns, then the context JSON and the question.
- `generationConfig`: `responseMimeType: "application/json"`, `responseSchema`, temperature 0.2, max output 700 tokens.
- 15 second timeout.

Schema:

```
reply: string
blocks: ("status" | "queues" | "notifications" | "history" | "approvals" | "reports" | "profile")[]
actions: {
  type: "join" | "leave" | "approve" | "decline" | "go" | "download_report" | "mark_read_all" | "refresh"
  queueIndex?: number
  approvalIndex?: number
  screen?: ScreenId
  report?: "summary" | "queues" | "users" | "history"
  format?: "csv" | "pdf"
}[]
suggestions: string[]
```

Indexes refer to the context lists, not database ids, so the model cannot garble an id. The server resolves, validates, and drops unknown actions, then caps the reply at 1200 characters.

## Response to the client

```
reply: string
blocks: AssistantBlock[]
actions: (AssistantAction & { label, tone })[]
suggestions: string[]
source: "ai" | "basic" | "action"
screen: ScreenId
```

Blocks are built from the database **after** actions run:

- `status`: entries with queue name, status, position, wait, almost-ready.
- `queues`: queue cards with wait, length, open/full, and a Join button.
- `notifications`: latest rows, unread state, Mark all read.
- `history`: past visits and outcomes.
- `approvals`: pending people with Approve and Decline.
- `reports`: report types with Download CSV and Download PDF.
- `profile`: name, account role, sign-in provider, phone presence (not the number).
- `notice`: success/error/info result from an action.

## Action execution

A model action is turned into a concrete action with queue id and entry id from the context. Execution uses the existing services, so permissions and queue rules are not duplicated:

- join: `joinQueue(userId, queueId)`
- leave: `leaveQueue(userId, queueId)`
- mark read: `markAllNotificationsRead(userId)`
- approve/decline: `decideApproval(request, queueId, entryId, { approve })`
- restore (Undo approve): `requireLinePermission(..., "approve")`, reject unless the entry is active in that queue, set `PENDING_APPROVAL` and notify

All run in listed order, stop at three, and collect success or the `ApiError` message. `go`, `download_report`, and `refresh` are returned to the client, not executed.

Action clicks send `{kind: "action", action, screen}`. That path validates the action against a fresh context, executes it, appends a notice, and returns no model call. An Undo is just another action click.

After a successful action the client calls `session.refresh()`, emits `sq:assistant-data-changed`, and the notification context and admin dashboard reload their own data.

## Rate limit and logging

New table `assistant_turn (turn_id, user_id, created_at)` with `(user_id, created_at)` indexed.

- 6 questions per rolling minute per user.
- 150 per rolling day per user.
- Both `ask` and `action` count; the sixth next-minute refusal is `429 RATE_LIMITED` with "Give me a moment — try again in a few seconds."
- Rows older than two days are deleted on roughly one in twenty turns.

One `console.info` line per turn: source, duration, block kinds, action types, and outcome. No question or answer text.

## Client UI

- `AssistantProvider` lives in `(app)/layout.tsx` under the session and notification providers. It owns open state, transcript, pending state, suggestions, last screen, and persistence.
- A 3.5rem launcher sits fixed at the bottom-right, clear of the bottom-centre toast, with safe-area padding. It shows a badge for "Your turn", "Awaiting approval", or the unread count, with the reason in its accessible name.
- The bubble opens a dialog panel: focus moves in, Tab is trapped, Escape closes, focus returns, and `aria-expanded` stays truthful. Desktop is a 24rem floating panel; mobile is a full-height sheet with a grabber.
- The full page renders the same panel, wider, with a header and a "Back to page" control. The launcher hides there.
- `Ctrl/Cmd+J` toggles the assistant.
- Cards are compact and use existing tokens. Status and almost-ready use the same semantic colours as the queue screens.
- Empty state shows a live summary (current entry, unread count, and an Approvals prompt for staff) plus three screen-specific prompt pills. Pills also sit above the composer after a reply.
- Composer is an auto-growing textarea, Enter sends, Shift+Enter breaks the line, 500 characters, visible count near the limit.
- Transcript is a `role="log"`, messages are ordered lists, pending is announced, errors have Retry.
- Thumbs up/down per assistant reply, posted to `assistant_feedback (feedback_id, user_id, question, answer, helpful, screen, created_at)`.
- Reduced motion disables the panel and bubble animations.

## Local fallback

Runs when `GEMINI_API_KEY` is blank, the call times out, the response is not valid JSON, or the provider returns non-2xx.

It uses the old regex vocabulary, upgraded to return blocks and actions:

- status/position/wait → status card and authoritative sentence
- join / "shortest" / "where can I go" → sorted queue cards with Join
- leave → leave action when in an entry
- notifications / "what did I miss" → notification card and unread count
- history, profile, reports, approvals → their cards
- greeting, unclear, unknown → help text plus screen suggestions

Fallback actions still go through the same executor and permissions. The reply reports `source: "basic"`; the UI shows a small "Basic help" tag and a Retry.

## Quick prompts

Three per screen by default, plus up to three model suggestions, deduped and capped at four. Examples:

- status: "How long is my wait?", "Leave my queue", "Which queue is shortest?"
- join: "Which queue is shortest?", "How do I join?", "What do these waits mean?"
- notifications: "What did I miss?", "Mark all as read"
- admin: "What needs approval?", "Download today's summary"
- reports: "Download a usage summary as CSV", "What do these metrics mean?"
- history: "Show my last visit", "How do I join again?"

## Success criteria

- Asking "what are the queues?" shows real queue cards, and Join joins the selected queue from the card.
- Asking to leave executes the leave and offers Rejoin; the queue status page reflects it without a reload.
- Asking "what did I miss?" shows unread rows and a working Mark all read.
- An owner asking "what needs approval?" sees pending people and can approve one; a non-admin gets an explanation.
- A permitted admin can download CSV and PDF from chat; a non-admin gets an explanation.
- The reply is model-written when the key is present, and the fallback still answers every screen when it is not.
- Production, preview, and local all have a key path; local no longer defaults to fallback.
- No email, phone, user id, entry id, or token appears in the model request.
- Rate limit returns 429 after six questions in a minute.
- Keyboard, focus, Escape, screen reader labels, mobile sheet, both themes.

## Risks

- A wrong action on a stale screen. Mitigated by a fresh context and server-side validation; Undo covers the common case.
- Prompt injection in admin-authored queue names. Mitigated by JSON framing, fixed schema, allow-listed screens and types.
- Model quotas. Mitigated by flash-lite, 700 output tokens, one call, 6/minute and 150/day.
- A long context on a busy admin account. Mitigated by caps and truncation.
- The bubble covering content. Mitigated by size, safe area, a footer-independent position, and collapse on the full page.