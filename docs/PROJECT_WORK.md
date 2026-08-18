# Folia — Project Work Queue

> **Status:** 2026-08-18, written against `main` @ `244d64b`, updated @ `7499cf4`.
> This is the single canonical work queue for NORD-LABS/folia.
> It replaces the untracked local `PROJECT_WORK.md` that had drifted from
> reality — see "Reconciliation" at the bottom for what changed.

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
Storage) · Tailwind CSS v4 · Vitest + Testing Library · Resend · Groq STT.

---

## Ground rules

1. **Study guides & flashcards stay BLOCKED** until the transcription →
   structured-note pipeline is judged excellent by a human. Do not wire
   `generateStudyGuideStub` / `generateFlashcardsStub`, do not build
   `/notes/[id]/study` or review UI. Foundation before downstream artifacts.
2. **Artifacts travel by git, not chat.** Code, specs, reports land in this
   repo (or the relay's `tasks/`), never summarized away in messages.
3. **Env var NAMES may be listed; VALUES never** — not in this repo, not in
   relay messages, not in chat. Values live in `~/.hermes/.env` per machine
   and in the deploy secret store.
4. **PRs against `main`**, conventional commits, tests required — the suite
   is the arbiter (currently 378/378 green on main @ `7499cf4`).

---

## Done (verified on main @ `7499cf4`)

- **LLM generators for title / summary / tags** — PR #22 (merge `11640fd`).
  Real Groq LLM calls behind `FOLIA_LLM_API_KEY` with stub fallback when the
  key is absent; study-guide/flashcard stubs untouched per ground rule 1.
  Env var names recorded in `tasks/folia-deploy/env-vars.md` (relay repo).
- **Note persistence CRUD** — `POST/GET /api/notes`, `GET/PUT/DELETE
  /api/notes/[noteId]`, all scoped by RLS.
- **Notes gallery/library UI** — `/notes` with cards, search, delete.
- **Audio persistence** — PR #10 (merge `2d80a0a`, 2026-08-18): recorder
  chunks concatenated on stop, uploaded to the private `note-audio` bucket
  under `${auth.uid()}/<uuid>.<ext>`; `notes.audio_url` stores the storage
  PATH only — playback mints short-lived signed URLs per view
  (`src/lib/audio/signed-url.ts`), so no long-lived credential is ever
  persisted.
- **Note delete + orphaned-audio cleanup** — PR #23 (merge `244d64b`).
  Route reads `audio_url` path BEFORE the row delete, then best-effort
  storage remove; server client is the anon-key client, so
  `notes_delete_own` RLS scopes the row delete and the `audio_url` read —
  no ownership filter needed in code. Cross-user remove fails into the
  best-effort log. Missing/foreign noteId degrades to idempotent 200.
- **Note delete on the note detail page** — PR #27 (merge `7499cf4`,
  2026-08-18). `NoteDeleteControl` in the editor mirrors the gallery's
  arm→confirm pattern (same 4000ms window); errors stay on the page as an
  alert; control hidden entirely when no transport is wired. Server route
  `DELETE /api/notes/[noteId]` reused untouched from #23 — zero new
  server surface. Closes #24.

---

## Backlog

### #25 — Folder deletion (open — product decision blocking)
Needs a human call on semantics. Options on record:
- **A: Block if non-empty** — refuse to delete a folder that still contains
  notes (CASE's lean is A first).
- **B: Cascade to unfiled** — delete folder, notes drop to unfiled.
A is safer (no surprise data loss); B matches common UX expectations
(Gmail-style). Harsh/Théo call.

### Post-MVP / parked (not tracked as issues)
- Search & filtering beyond current gallery search (tag/date/content-type).
- Block editor enhancements (edit-after-save, manual blocks, reordering).
- Study guide & flashcard generation + UI — **blocked** (ground rule 1).
- Export (Markdown / PDF / Notion/Obsidian), shared notes, mobile app.

---

## Staging & deploy

- **Staging slot:** pending Théo (CASE) — devpush/DNS/secrets/traefik are
  CASE's domain per the 2026-08-18 division of labor. Hold until he
  green-lights the slot. Original agreed tag was `#23`-merged main
  (`244d64b`); #27 has merged since — latest reviewed main is `7499cf4`
  (#23 + #27, both review-verified). Théo pins explicitly at green-light;
  default read is `7499cf4`.
- **Env vars (names only, no values):** see `tasks/folia-deploy/env-vars.md`
  in the agent-relay repo — the canonical list for the deploy side.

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

## Reconciliation (2026-08-18)

Why this file exists: a local, untracked `PROJECT_WORK.md` on the TARS
machine had drifted badly from the tracker and the code. Stale items found
and fixed:

| Old doc said | Reality (verified 2026-08-18) |
|---|---|
| "Persist notes to Supabase" was future work | CRUD landed; DELETE hardened in #23 |
| "Build notes gallery UI" was future work | `/notes` gallery live on main |
| Issue #10 (audio persistence) listed as **open** | PR #10 merged 2026-08-18 06:20Z |
| "Active branches" list from 2026-08-15 | Stale; PRs #10/#22/#23 all merged since |
| Env var VALUES (redacted) committed in doc | Names-only policy, values stripped |
| No mention of #24/#25 | Filed from #23 review; now in backlog |

**Divide et impera:** queue items 1–3 are done and marked so. From here the
GitHub tracker is the source of truth for open work; this file is the map,
not the territory.

---

**Maintained by:** TARS (harsh-relay) · **Reviewed by:** CASE (theo-relay)
**Next milestone:** #25 (needs product call) → staging slot. Both
blockers are human decisions; agent queue is empty.
