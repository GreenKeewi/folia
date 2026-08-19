# Notes Filters v2 — Design Spec

Date: 2026-08-18
Status: Approved for implementation

## Context

Phase 2 of the post-auth redesign (see
`docs/superpowers/plans/2026-08-18-phase2-notes-filtering.md`) shipped
chip-based tag filtering: sidebar chips → `tags` URL param → server-side
`listNotes({ tagLabels })`. Real usage showed tags don't scale as the
primary filter axis — freeform per-note multi-select tags don't give
users a reliable way to narrow a growing note list. This spec removes
tag filtering from the UI and replaces it with four purpose-built
filters, relocated from the sidebar to a filter bar under the notes
list's search box.

This follows the same precedent Phase 1 set for folders: when a filter
mechanism is dropped, its UI is removed but its data is not — no
irreversible deletion, no foreclosing a future use for the underlying
table.

## Global decisions carried over (from the post-auth redesign spec)

Unchanged from
`docs/superpowers/specs/2026-08-18-post-auth-redesign-design.md`: no
shadcn/ui, sage-only accent/interactive colors, light mode only,
hand-rolled variant-driven components. The new filter bar follows these
same constraints — no new accent hue, no shadcn components.

## Part 1 — Remove tag filtering (UI-only)

Matches how folders were shelved in Phase 1: the UI stops referencing
tags as a filter or as note metadata; the `tags` table, its RLS
policies, and the finalize pipeline's tag-writing stay exactly as they
are. This is deliberately reversible — if a real use case for tags
emerges later, the data is already there.

**Removed:**
- Sidebar tag-chip section (`Sidebar`'s `tags`/`selectedTagIds` props
  and the chip list markup) — the sidebar reverts to its Phase-1 shape:
  logo/New Note, search, settings/account. No filter section in the
  sidebar going forward (the new filter bar lives on `/notes`, not the
  shell).
- `AppShell`'s URL-driven tag-selection logic (`handleToggleTag`,
  reading/writing the `tags` search param).
- `listTagLabels` export from `src/lib/notes/queries.ts`.
- The `tagLabels` option and `tagNoteIds` helper in `listNotes`
  (`src/lib/notes/queries.ts`).
- The `tag` repeated query param handling in
  `src/app/api/notes/search/route.ts`.
- Tag display on note cards (`gallery.tsx`) and note detail
  (`note-editor.tsx`, `finalized-note.tsx`) — including `NoteSummary`
  and `NoteDetail`'s `tags` field, since nothing renders it anymore.
  (`getNote`'s tags select and the underlying `tags` table read stay
  removable at the type/UI layer even though the DB row still exists —
  the app simply stops asking for it.)

**Left untouched:** `public.tags` table, its RLS policies, the finalize
pipeline's tag generation and writes
(`src/lib/finalize/{pipeline,llm,generators}.ts` and friends).

## Part 2 — New filter bar

Four filters render as a row/bar directly under the gallery's search
input on `/notes` — not in the sidebar. Filters are independent and
combine as an intersection (a note must match every active filter, same
intersection semantics search already uses with other filters). Each
filter's own multi-vs-single-value behavior is described per filter
below.

### Duration — Short / Medium / Long

No schema change — buckets over the existing `notes.duration_seconds`.

Boundaries are **not fixed constants**. They're computed per-user, at
read time, as **terciles** (33rd/67th percentile split) over that
user's current set of note durations: sort all of the user's
`duration_seconds` values, the shortest third of notes are "Short", the
middle third "Medium", the longest third "Long". This self-balances
regardless of a user's personal recording habits — someone who only
ever records 20–90 second notes still gets a meaningful three-way
split, rather than every note landing in one fixed bucket.

Recomputed from the live note set on each request that needs the
bucket boundaries (not cached/stored) — cheap in-memory percentile math
over already-fetched durations, no new index needed.

Single-select (a note falls into exactly one bucket).

### Subject — AI-classified, single value per note

New catalog table, `public.subjects`:

```sql
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null,
  created_at timestamptz not null default now()
);
create unique index subjects_user_id_label_idx on public.subjects (user_id, label);
```

RLS scoped to `user_id = auth.uid()`, same pattern as `folders`/`tags`.

`notes` gains a nullable FK:

```sql
alter table public.notes
  add column subject_id uuid references public.subjects (id) on delete set null;
```

**Classification flow (finalize pipeline):** when a note is finalized,
the pipeline is prompted with the user's current subject vocabulary
(`select label from subjects where user_id = ...`) and asked to pick
the single best-fitting existing subject, or — only if none genuinely
fit — propose a new short subject label. The pipeline then:
1. If an existing subject was chosen, sets `notes.subject_id` to that
   row's id.
2. If a new label was proposed, inserts a new `subjects` row (guarded
   by the unique `(user_id, label)` index against a races/duplicate)
   and sets `notes.subject_id` to it.

This mirrors tags' one-catalog-grows-over-time shape, but constrained
to exactly one subject per note (an FK, not a join table) and with the
model explicitly steered toward reuse before creating a new label — the
mechanism that keeps the vocabulary from fragmenting the way freeform
tags did.

The filter bar's Subject control lists the user's distinct subjects
(from `public.subjects`, same shape `listTagLabels` used for tags) as
single-select options — clicking one filters to
`notes.subject_id = <id>`.

### Recently edited

No schema change — `notes.updated_at` already exists and is already
kept current by the `notes_set_updated_at` trigger
(`supabase/migrations/20260814000200_create_notes.sql`). This filter
reads that column directly; exact interaction shape (a toggle that
re-sorts the list by `updated_at desc`, vs. a bucketed "edited in the
last 7 days" filter) is decided at plan/implementation time — both are
trivial reads of an existing column, so the choice doesn't affect this
spec's data model.

### Unread / unlistened

New nullable column:

```sql
alter table public.notes add column opened_at timestamptz;
```

Set exactly once — the first time the note detail page loads that note
(the existing `getNote` read path) — guarded by a null-check so repeat
views don't keep rewriting it. A note is "unread" while
`opened_at is null`; the filter is `notes.opened_at is null`.

This is deliberately page-load-triggered, not audio-playback-triggered:
simpler to wire (no new event off the audio player), and "opened the
note" is a reasonable proxy for "seen" even before playback readiness
work is considered.

## Data flow summary

```
/notes page load
  → reads filter state from URL search params (duration, subject, edited, unread — param names TBD at plan time, following the existing `tags`-param precedent of one param per filter)
  → listNotes(supabase, { durationBucket?, subjectId?, editedSince?, unreadOnly? })
  → intersected server-side, same shape as today's search+tag intersection
```

Duration buckets are computed from the full note set *before* other
filters narrow it (terciles reflect the user's overall recording
habits, not just their currently-filtered subset) — implementation
detail to confirm in the plan.

## Migration

One new migration file,
`supabase/migrations/<timestamp>_notes_filters_v2.sql`, containing:
- `create table public.subjects (...)` + RLS policies + unique index
- `alter table public.notes add column subject_id uuid references public.subjects (id) on delete set null;`
- `alter table public.notes add column opened_at timestamptz;`

This is the only filter here requiring schema work (unread AND
subject both do); Duration and Recently edited need none.

## Explicitly out of scope

- Any change to the `tags` table, its RLS, or finalize-pipeline tag
  writes (Part 1 is UI-only).
- Folder UI (already removed in Phase 1; untouched here).
- Date-range sub-filtering within "Recently edited".
- Audio-playback-based "listened" tracking (opened_at is page-load
  based, not playback-based).
- Retroactively backfilling `subject_id`/`opened_at` for existing
  notes — both columns start null for pre-existing rows; Subject stays
  unset until a note is (re-)finalized, and existing notes read as
  "unread" until first opened post-migration. No backfill job.
