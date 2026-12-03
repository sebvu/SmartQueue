# Handoff

## Progress

- Verified that server field-error mapping still renders on `/registration` after the session redirect guard landed.
- Trace confirmed three things:
  - `AppShell` treats `/registration` as an intentional exception (`isGuarding` only follows `loading`), so signed-out visitors keep the forms mounted instead of being redirected.
  - Failed login/register submits never call `refresh()`, so `SessionBoundary` does not bump or remount on an error and the entered values plus errors survive.
  - `postJson` → `AuthApiError.fields` → `mapFieldErrors` still places `email`/`password` (login) and `username`/`email`/`password` (register) messages under the correct inputs; only unmapped fields use the general message.
- No component code change was needed for this item; validation behavior is unchanged.

## Current state

- `npx tsc --noEmit` passes.
- Touched files: `PROGRESS-LOGIC.md`, `HANDOFF.md`.
- No READ-ONLY, backend, schema, or `agent.sh` changes.

## Blockers and READ-ONLY notes

- None for this item.

## Exact next item

- [ ] Ensure `/registration` clears stale mode/error state when switching login/register after a failed submit.