# Queue assistant

The queue assistant is the floating helper in the signed-in app. It answers
questions from live queue data and can carry out a small, fixed set of actions
that the person explicitly chooses. It is grounded: the model sees a server-built
snapshot, speaks in list indexes, and the server resolves those indexes back to
real records. SmartQueue facts always come from that snapshot; general knowledge
questions get a one- or two-sentence answer from the model, falling back to a
short notice offline. It cannot create, edit, or delete queues.

The full-page view lives at `/queue-assistant`.

## Where it lives

| Part | File |
|---|---|
| Floating launcher and `Ctrl`/`Cmd`+`J` shortcut | `app/ui/assistant/AssistantLauncher.tsx` |
| Floating/page panel, composer, transcript | `app/ui/assistant/AssistantPanel.tsx` |
| Cards and action chips | `app/ui/assistant/AssistantBlocks.tsx` |
| Shared provider, request state, `sessionStorage` transcript | `app/lib/AssistantContext.tsx` |
| Page shell | `app/(app)/queue-assistant/page.tsx`, `page-client.tsx` |
| Screen mapping and labels | `app/lib/assistantScreens.ts` |
| Route | `app/api/me/queue-assistant/route.ts` |
| Feedback route | `app/api/me/queue-assistant/feedback/route.ts` |
| Orchestrator | `app/lib/server/queueAssistant.ts` |
| Context builder | `app/lib/server/assistant/context.ts` |
| Gemini call and parser | `app/lib/server/assistant/gemini.ts` |
| Prompt and JSON schema | `app/lib/server/assistant/prompt.ts` |
| Local fallback | `app/lib/server/assistant/fallback.ts` |
| Action resolution and execution | `app/lib/server/assistant/actions.ts` |
| Block builders | `app/lib/server/assistant/blocks.ts` |
| Quota | `app/lib/server/assistant/rateLimit.ts` |

`AssistantProvider` wraps every `(app)` screen. The launcher is hidden on
`/queue-assistant`, where the page panel is always open. The transcript and the
last screen id are kept in `sessionStorage` (`sq_assistant`, `sq_assistant_screen`),
capped at 40 messages, survive reloads in the same tab, and are cleared when the
provider unmounts (including sign-out). Nothing is stored on the server except
quota rows and optional thumbs feedback.

## Server flow

1. `POST /api/me/queue-assistant` validates the body and requires a signed-in user.
2. `answerAssistant` checks the quota and records the turn.
3. `buildAssistantContext` rebuilds the snapshot from the database for that user:
   profile, current entries, queues, notifications, history, approvals, and report
   access.
4. For `kind: "ask"`, `askGemini` makes one `generateContent` call with a JSON
   response schema and a 15-second timeout. The reply must parse to
   `{ reply, blocks, actions, suggestions }`; anything else is treated as a failure.
5. On a missing key, HTTP error, timeout, blocked finish reason, empty text, or
   parse failure, `fallbackTurn` answers from the same snapshot. The turn still
   returns 200 with `source: "basic"`. Gemini failures never become a 500.
6. Model actions are re-resolved against the context, executed, and the context is
   rebuilt so cards show post-action state.
7. For `kind: "action"` (a card or chip click), no model is called. The action is
   checked against the fresh context, executed, and the reply contains notices and
   follow-up chips.

An ask is one model call. There is no tool loop, and no background work
continues after the response.

## Screen context

The pathname never reaches the server. `screenFromPath` maps it to a screen id and
the route receives only that id.

| Route | Screen id |
|---|---|
| `/user-dashboard` | `dashboard` |
| `/join-queue` | `join` |
| `/queue-status` | `status` |
| `/notifications` | `notifications` |
| `/history` | `history` |
| `/profile` | `profile` |
| `/reports` | `reports` |
| `/admin-dashboard` | `admin` |
| `/join-link/<token>` | `join_link` |
| anything else | `other` |
| `/queue-assistant` | reuses the previous screen |

The screen selects default prompts and steers the fallback. The optional
`queueId` is the person's first active entry, used only to highlight a queue. Links
to Join queue can carry `?service=<queueId>`; the join screen preselects that
service once its list loads. A queue card's own Join button posts the action
directly instead of navigating.

## Data sent to Gemini

The model receives the question, the last six transcript turns (trimmed to 500
characters), and this snapshot:

| Field | Contents |
|---|---|
| `now` | ISO time, used for the prompt's date |
| `screen` | screen id |
| `user` | name, role, auth provider, `canManage`, `hasPhone` |
| `entry`, `activeEntries` | queue name, status, position, wait minutes, almost-ready |
| `openQueues` | name, description, wait, length, open/full flags, list index |
| `notifications` | message, type, read flag, created time, list index |
| `history` | queue name, outcome, ended time |
| `approvals` | person name, queue name, joined time, list index |
| `unreadCount`, `canManage`, `canReport`, `reportTypes` | capability summary |

Names, statuses, and queue text are capped before sending. `cleanContext` strips
every `queueId` and `entryId` from the payload, and an email-shaped string is
replaced with `[email]` as a second guard. The model never sees an email address or
a user id. Queue and entry IDs stay on the server; cards sent back to the browser
do contain them so a button can name its target.

## Blocks

A reply can contain these blocks, rendered by `AssistantBlocks`:

| Kind | Shows |
|---|---|
| `status` | the person's active entries, position, wait, almost-ready accent |
| `queues` | queue cards with wait, length, closed/full state, Join |
| `notifications` | recent alerts, unread markers, Mark all read |
| `history` | past visits with outcome and date |
| `approvals` | pending people with Approve and Decline |
| `reports` | the four report types with CSV and PDF downloads |
| `profile` | name, role, provider, whether a phone is on file |
| `notice` | success, error, or info sentence |

`approvals` needs queue staff access and `reports` needs an owned organization or admin rights on at least one queue
(covering only those administered queues); either becomes an info notice otherwise. Cards are read-only snapshots: they change only after the person clicks a
button and the server rebuilds them.

## Actions

Actions are a closed union. Nothing else can be executed.

| Action | Fields | Effect |
|---|---|---|
| `join` | `queueId` | joins an open, not-full queue |
| `leave` | `queueId` | leaves a queue the person is in |
| `mark_read_all` | none | marks every alert read |
| `approve` | `queueId`, `entryId` | approves a pending entry |
| `decline` | `queueId`, `entryId` | declines a pending entry |
| `restore` | `queueId`, `entryId`, `personName` | puts an approved entry back under review and notifies the person |
| `go` | `screen` | navigates to a known screen |
| `download_report` | `report`, `format` | downloads a permitted report as CSV or PDF |
| `refresh` | none | refreshes session data |

The model returns indexes, not IDs: `queueIndex` is zero-based into `openQueues`,
and `approvalIndex` is zero-based into `approvals`. A question about state is
answered without acting — "who is waiting for approval?" shows the rows and
changes nothing; an imperative on the same screen ("approve them") writes. The
model sends at most one decision per approval, and `resolveActions` keeps only the
first if it sends both approve and decline. `resolveActions` looks each
index up in the fresh context, drops an action whose target is missing, closed,
full, already joined, or outside the person's permissions, and caps the list at
three. Clicked actions are checked again by `normalizeAction`: IDs must still exist
in the current context. `restore` deliberately accepts an entry outside the context,
then reloads it and re-checks queue permission and `WAITING`/`FIRST_IN_LINE` status
before writing. Stale clicks therefore fail as an error notice, not a bad write.

Successful writes add undo follow-ups: join → "Undo join" (leave), leave → "Rejoin",
approve → "Undo approve" (restore). Decline and restore point at the admin screen.
Follow-up chips are deduplicated and capped at four, and suggestions are
deduplicated, padded with screen defaults to three, and capped at four. Action
chips are disabled while another turn is pending.

## Quota and failures

Each user gets **6 turns per minute** and **150 per day**; both count asks and
action clicks. Over the limit is `429 RATE_LIMITED`. Quota rows older than 48 hours
are removed on roughly every twentieth turn.

Failures inside an action (left twice, stale approval, no permission) are returned
inside an HTTP 200 reply as an error notice plus Retry, so the conversation keeps
its place. The route itself returns 400 for a bad body, 401 for no session, 429
for quota, and 500 only for an unexpected crash. Gemini problems are always
fallback turns.

## Privacy and presentation

- The header says `AI` when a key is configured and `Basic help` when it is blank.
  A reply produced by the fallback is tagged "Basic help" under its text.
- The footer says answers can be wrong, that questions may go to Google Gemini when
  enabled, and that no email is sent.
- The transcript is a `role="log"` list; the panel is a focus-trapped dialog with
  Escape to close and focus returned to the launcher.
- Thumbs are optimistic and disabled after one click. Each stores the question, the
  answer (up to 1200 characters), the helpful flag, and the screen for manual
  review; there is no feedback dashboard yet.
- The assistant does not render markdown, stream tokens, take voice or files, or
  localize; it is English only.

## Environment

`GEMINI_API_KEY` is optional. With no key, the assistant still answers common
questions through `fallback.ts` and shows `Basic help`. To enable the model:

1. Create a key at <https://aistudio.google.com/api-keys>.
2. Put `GEMINI_API_KEY=<key>` in `.env.local` (or the Vercel Development/Preview
   environment), optionally with `GEMINI_MODEL`.
3. Restart the server. `GEMINI_MODEL` defaults to `gemini-3.1-flash-lite`.

Never commit a real key. A blank key or one containing only spaces counts as
unset. Production needs its own value; the key is read on the server only.

## Adding a block or action

A block:

1. Add the kind to `ModelBlockKind` in `app/lib/server/assistant/modelTypes.ts` and
   to the `AssistantBlock` union in `app/lib/assistantTypes.ts`.
2. Add a builder in `app/lib/server/assistant/blocks.ts` and any new context fields
   in `context.ts`.
3. Add the kind to the prompt's block list/schema and to `MODEL_BLOCK_KINDS`.
4. Map it in `fallback.ts` where the screen should suggest it.
5. Render it in `AssistantBlocks.tsx` with tokens only.
6. Add cases in `assistantBlocks.test.ts` and, when data is new, `assistantContext.test.ts`.

An action:

1. Add the request shape to `AssistantAction` and `ModelAction`; add it to
   `ACTION_TYPES` in `prompt.ts` and the route's `ACTION_TYPES`.
2. Add the model shape (`queueIndex`/`approvalIndex` or literal fields) to
   `parseAction` in `gemini.ts` and to `RESPONSE_SCHEMA`.
3. Resolve it in `resolveModelAction`, re-check it in `normalizeAction`, and execute
   it in `executeActions`.
4. Add the label to `ACTION_LABELS`, a follow-up in `followUps`, and the UI branch in
   `AssistantPanel.tsx` if it is client-side (`go`, `download_report`, `refresh`).
5. Extend the route validation and tests (`assistantActions.test.ts`,
   `assistantRoute.test.ts`, `assistantGemini.test.ts`).

Keep SQL in `repo.ts`, services reusable, and every write inside the action layer.

## Tests

| File | Covers |
|---|---|
| `app/lib/assistantScreens.test.ts` | path mapping, previous-screen fallback, labels |
| `app/lib/server/assistantContext.test.ts` | snapshot caps, highlight, permissions |
| `app/lib/server/assistantFallback.test.ts` | every screen and common question |
| `app/lib/server/assistantGemini.test.ts` | prompt, schema, parser, timeouts, HTTP failures |
| `app/lib/server/assistantActions.test.ts` | allow-list resolution, execution, undo |
| `app/lib/server/assistantBlocks.test.ts` | each card and notice |
| `app/lib/server/assistantRateLimit.test.ts` | minute and day quota |
| `app/lib/server/assistantRoute.test.ts` | auth, validation, fallback, actions, 429 |
| `app/lib/server/assistantFeedback.test.ts` | feedback auth, validation, storage |
| `app/lib/server/queueAssistant.test.ts` | orchestration, caps, source and logging |

Run the set with:

```bash
npx vitest run app/lib/assistantScreens.test.ts app/lib/server/assistantContext.test.ts \
  app/lib/server/assistantFallback.test.ts app/lib/server/assistantGemini.test.ts \
  app/lib/server/assistantActions.test.ts app/lib/server/assistantBlocks.test.ts \
  app/lib/server/assistantRateLimit.test.ts app/lib/server/assistantRoute.test.ts \
  app/lib/server/assistantFeedback.test.ts app/lib/server/queueAssistant.test.ts
```

## Manual smoke

Run the fallback path without spending model quota:

```bash
GEMINI_API_KEY="" GEMINI_MODEL="" npx next dev -p 3101
```

Sign in as `sam@example.com` / `password123`. Open the launcher on each screen and
confirm the panel, header, focus trap, Escape-to-return, `Ctrl`/`Cmd`+`J`, and the
screen-specific suggestion chips. Ask status, queues, notifications, history,
profile, and reports; click each card button and its undo or follow-up chip. Open
`/queue-assistant`, navigate while it is open, and check a narrow phone width and a
short landscape viewport. As `owner@example.com`, approve and undo; the report
buttons should download CSV and PDF.

For the model path, set `GEMINI_API_KEY` and repeat the same questions. Replies
should come from the model, the header should not say `Basic help`, and the footer
should mention Gemini. A blank or failing key must always fall back, never 500.

## Troubleshooting

| Symptom | Check |
|---|---|
| 429 with `RATE_LIMITED` | six turns were used in a minute, or 150 today. Wait, or inspect `assistant_turn`. |
| 400 with `VALIDATION_ERROR` | read `error.fields`: `screen`, `message`, `action.*`, or `history.*`; the screen must be one from `ASSISTANT_CONTEXT_SCREENS` and text caps are 500/1200. |
| Everything answers "Basic help" | `GEMINI_API_KEY` is blank, or Gemini returned an error/timeout/bad JSON. Check the server log line `assistant gemini ...`; the request is still valid. |
| A card button says the action is unavailable | the target changed since the card was built. Ask again to rebuild the context. |
| No launcher | `/queue-assistant` hides it by design; another screen should show it. |
| Transcript vanished | `sessionStorage` is per tab and is cleared on sign-out or provider unmount. |