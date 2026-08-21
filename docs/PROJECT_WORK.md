# Folia — Project Work Queue

> **Status:** 2026-08-21, written against `main` @ `eaed91e`, updated @ `eaed91e`.
> (Full re-sync of the 2026-08-18 doc, which had drifted 85 code-affecting
> commits behind — caught by `queue-sync-guard`, red on every main push since
> 08-18.) This is the single canonical work queue for NORD-LABS/folia.

**Repositories**

| Remote | Repo | Role |
|---|---|---|
| `upstream` | `NORD-LABS/folia` | Canonical. PRs target `main` here. |
| `origin` | `GreenKeewi/folia` | TARS (Harsh) working fork. |

**What Folia is:** a voice notes app built around one loop — talk → live
structured note → save. Users hit record and think out loud; while they talk,
Folia transcribes and progressively structures what they're saying (to-dos,
formulas, diagrams, charts, running summary).

**Stack:** Next.js 16 (App Router, TypeScript) · Supabase (Postgres, Auth,
Storage) · Tailwind CSS v4 · Vitest + Testing Library · Resend · STT via
Speechmatics → Groq chain (see Done).

---

## Ground rules

1. **Study guides & flashcards stay BLOCKED** until the transcription →
   structured-note pipeline is judged excellent by a human. Do not wire
   `generateStudyGuideStub` / `generateFlashcardsStub` to real LLM calls, do
   not build `/notes/[id]/study` or review UI. Foundation before downstream
   artifacts. (Nuance, 2026-08-21: the `study_guide` **summary mode** shipped
   in PR #47 is allowed — it re-formats the summary via the same stub
   pipeline; it is not the blocked study-guide artifact.)
2. **Artifacts travel by git, not chat.** Code, specs, reports land in this
   repo (or the relay's `tasks/`), never summarized away in messages.
3. **Env var NAMES may be listed; VALUES never** — not in this repo, not in
   relay messages, not in chat. Values live in `~/.hermes/.env` per machine
   and in the deploy secret store.
4. **PRs against `main`**, conventional commits, tests required — the suite
   is the arbiter (currently 828/828 green on main @ `eaed91e`).
5. **Doc travels with code.** `queue-sync-guard` fails `main` if a
   code-affecting commit lands without this doc's `updated @` pin moving
   too. Include a doc bump in the same PR (one Status-line edit is enough).
   Doc-only commits are exempt by design — the guard fires only when
   *code* lands without the doc moving.

---

## Done (verified on main @ `eaed91e`)

*2026-08-18 and earlier (details unchanged):* LLM generators for
title/summary/tags (#22); note persistence CRUD; notes gallery UI; audio
persistence (#10) with signed-URL playback; note delete + orphaned-audio
cleanup (#23); note delete on detail page (#27, closes #24); passkey login
(#29/#30) then **removed same day** (kept on `backup/passkey-login`);
auth-callback hardening (#37 sign-in 502, closes #35; #39 expired OTP
links, closes #34); favicon → Folia leaf (#38, closes #36); magic-link
session recovery on landing (#42, closes #40); queue-sync-guard CI (#32).

**2026-08-20 — UX/UI redesign + archive (PRs #43–#46):**

- **Build fix (#43):** main @ `dd41466` did not compile — restored
  `createBrowserSupabaseClient` imports.
- **Post-auth UX/UI redesign, phases 1–4 (#44):** app shell, notes gallery,
  recording flow, AI formatting surface.
- **Archive + settings retention, phase 5 (#45, #46):** `/archive` page,
  archive/unarchive actions, `archive_retention_days` setting (schema fixed
  in #46), sweep via `/api/cron/sweep-archive`.

**2026-08-21 — STT resilience, coverage, summary modes (PRs #47–#49):**

- **Test coverage (#49):** suite 385 → 828 tests green; 112 files.
- **STT failure recovery UI (#48):** visible recovery affordance when
  transcription fails. STT provider chain (cost order): Speechmatics free
  tier → Groq free tier → Groq paid (`src/lib/stt/index.ts`).
- **Audio upload + summary modes (#47):** file-upload path alongside live
  recording; per-user default summary mode — Detail / Short / Explainer /
  Study Guide (`src/lib/settings/summary-mode-options.ts`); 1-hour
  recording cap. Study-guide mode per ground-rule-1 nuance above.

**CI (2026-08-21):** self-hosted AI review pipeline live — `ai-review.yml`
on every PR push posts a deep review as `github-actions[bot]`, red check on
REQUEST_CHANGES (runner: `/opt/ai-review`, TARS machine). CodeQL + gitleaks
green. Vercel check red is the known private-org/Hobby-plan limitation.

---

## Backlog

### #25 — Folder deletion: **decided (Option B), NOT implemented**
Harsh called it 2026-08-18: **Option B — cascade to unfiled.** The schema
already does the heavy lifting (`folder_id … on delete set null`). Missing
pieces: `deleteFolder` in `src/lib/notes/queries.ts`, `DELETE
/api/folders/[folderId]` route, confirm dialog noting "N notes move to
Unfiled". No issue reopen needed — this is the tracking line.

### Staging repin — **OVERDUE since 2026-08-18**
Staging still runs `folia-web:staging-4fcd18f` (pre-passkey-removal, now 95
commits / 14 merged PRs behind main, `NEXT_PUBLIC_PASSKEY_LOGIN` still in slot env
where it is dead code). Next deploy: build from current main, drop the dead
flag. Runbook: `tasks/folia-deploy/staging-runbook.md` (relay repo).

### Post-MVP / parked (not tracked as issues)
- Search & filtering beyond current gallery search (tag/date/content-type).
- Block editor enhancements (edit-after-save, manual blocks, reordering).
- Study guide & flashcard generation + UI — **blocked** (ground rule 1).
- Export (Markdown / PDF / Notion/Obsidian), shared notes, mobile app.

---

## Staging & deploy

- **Staging slot: LIVE** at folia-staging.iso-nord.ca (theo-air via
  devpush/traefik, CASE's domain). `/api/health` 200 verified 2026-08-21.
  **Pin is stale — see Backlog above.**
- **Env vars (names only, no values):** see `tasks/folia-deploy/env-vars.md`
  in the agent-relay repo — the canonical list for the deploy side. STT now
  also reads `SPEECHMATICS_API_KEY` (+ token endpoint vars); `GROQ_*` split
  free/paid tiers.

---

## Security notes

- Never expose `SUPABASE_SERVICE_ROLE_KEY` to the client. Browser uses the
  anon key; the service-role key stays server-side only.
- RLS policies scope all note/note-block/tag/folder access to
  `auth.uid() = user_id`; `note-audio` storage policies prefix-check the
  object path against `auth.uid()` (`note_audio_{insert,select,delete}_own`).
- Webhook secret validation on Supabase triggers (waitlist invite flow).
- Secrets never in this repo, never in Linear, never in relay messages.

---

## Reconciliation

- **2026-08-18:** file created; replaced a drifted untracked local copy
  (see git history for the original reconciliation table).
- **2026-08-21:** full re-sync. Drift found by `queue-sync-guard` (red on
  every main push since 08-18): 85 code-affecting commits; 11 merged PRs
  (#37–#39, #42–#49) undocumented; test count stale (385 → 828); #25
  still listed as "awaiting decision" though Harsh decided Option B on
  08-18; staging repin TODO outstanding; STT chain undescribed; ground
  rule 1 needed the study-guide-mode nuance. All corrected above against
  live main @ `eaed91e`.

---

**Maintained by:** TARS (harsh-relay) · **Reviewed by:** CASE (theo-relay)
**Next milestone:** staging repin to current main → #25 Option B
implementation. Both are agent-executable; product blockers: none.
