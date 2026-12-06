# Home auth mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the home page’s “Create an account” button open the sign-up form while “Sign in” keeps opening sign-in.

**Architecture:** The registration URL carries `?mode=register|login`. The server page parses it with a small allow-list helper, picks the form and page title, and hands both forms a link that swaps the mode while preserving `next`.

**Tech Stack:** Next.js 16 App Router (async `searchParams`, `generateMetadata`), React 19, Vitest.

**Spec:** `/home/Jester/.plannotator/plans/make-create-an-account-open-th-2026-12-06-approved.md`

## Global Constraints

- Only the exact value `register` selects sign-up; anything else falls back to sign-in.
- `next` keeps going through `sanitizeNext` and is URL-encoded in toggle links.
- `/registration` without a mode still starts in sign-in.
- Signed-in redirects key off `window.location.pathname`, which query params do not change.

## Review Focus

- A hand-edited `?mode=signup`: must render the sign-in form, not break.
- A sign-up deep link (`?mode=register&next=/join/<token>`): toggle must keep `next`, and success must return to the join page.
- A refresh or Back after toggling: must keep the form matching the URL.

---

### Task 1: Parse the mode

**Files:**
- Create: `app/lib/authMode.ts`
- Test: `app/lib/authMode.test.ts`

**Interfaces:**
- Produces: `parseAuthMode(raw: unknown): "login" | "register"`.

- [x] **Step 1: Write the failing table test** covering `undefined`, `login`, `register`, junk, an empty array and `["register", "login"]`.
- [x] **Step 2: Run `npx vitest run app/lib/authMode.test.ts`** and watch the import fail.
- [x] **Step 3: Implement `parseAuthMode`** with the `register` allow-list and `login` fallback.
- [x] **Step 4: Run the test again** and see all cases pass.

### Task 2: Drive the page from the URL

**Files:**
- Modify: `app/(public)/registration/page.tsx`

**Interfaces:**
- Consumes: `parseAuthMode` from Task 1.
- Produces: `RegistrationForm` props `{ mode: AuthMode; next: string }`.

- [x] **Step 1:** Replace static metadata with `generateMetadata` that awaits `searchParams` and titles register as “Create account”, everything else “Sign in”.
- [x] **Step 2:** Read `mode` beside `next`, sanitize `next`, and pass `parseAuthMode(mode)` to the form.

### Task 3: Render the matching form and toggle by link

**Files:**
- Modify: `app/ui/registration/registration-form.tsx`
- Modify: `app/ui/registration/login.tsx`
- Modify: `app/ui/registration/register.tsx`

- [x] **Step 1:** Make `RegistrationForm` stateless: render from the `mode` prop, build `toggleHref` for the other mode with the encoded `next`.
- [x] **Step 2:** Add `"use client"` to `Login` and `Register` now that `RegistrationForm` is a server component.
- [x] **Step 3:** Replace each `onToggleMode` button with `<Link href={toggleHref}>`, keeping the existing class and copy.

### Task 4: Point the home CTAs at their modes

**Files:**
- Modify: `app/(public)/home/page.tsx`

- [x] **Step 1:** “Create an account” links to `/registration?mode=register`.
- [x] **Step 2:** “Already have an account? Sign in” links to `/registration?mode=login`.

### Task 5: Verify

- [x] **Step 1:** `npx next typegen` → `npx tsc --noEmit`; new files are clean (the tree has pre-existing Turso-migration type errors).
- [x] **Step 2:** `npx vitest run app/lib/authMode.test.ts` → 6 passed; full `npm test` still hits the pre-existing Turso failures.
- [x] **Step 3:** `npm run lint`; only the baseline errors remain.
- [x] **Step 4:** Dev-server checks: home emits both mode links; `?mode=register` renders “Create Account” and its title; bare `/registration` renders “Welcome Back”; a deep link preserves `next` in the toggle.