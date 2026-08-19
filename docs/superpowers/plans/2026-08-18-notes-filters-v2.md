# Notes Filters v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove tag-based filtering from the notes UI (leaving its data
untouched) and replace it with four new filters — Duration, Subject,
Recently edited, Unread — rendered as a filter bar under the `/notes`
search box, not in the sidebar.

**Architecture:** Tag removal is UI/query-layer only: `public.tags`, its
RLS, and the finalize pipeline's tag writes stay exactly as they are: only
`listTagLabels`, `tagLabels` filtering, the `tags` URL param, and tag
display are deleted. Duration and Recently-edited need no schema change
(`notes.duration_seconds`, `notes.updated_at` already exist). Subject and
Unread each need one migration: a new `public.subjects` catalog table +
`notes.subject_id` FK (Subject), and a nullable `notes.opened_at`
(Unread). Subject classification happens in the stateless
`finalizeNote` pipeline, which is handed the user's *existing* subject
labels (fetched by the finalize route before calling it) so the model can
reuse one instead of always minting a new label; the actual
catalog-row find-or-create happens in `saveFinalizedNote`, the only place
that already writes to the DB. The new filter bar's selected state moves
to `/notes`'s URL search params (`duration`, `subject`, `edited`,
`unread`), read server-side in `(app)/notes/page.tsx` and client-side by
`NotesGallery`'s existing debounced-refetch path — the same shape Phase 2
used for tags, just renamed and relocated out of the sidebar.

**Tech Stack:** Next.js 16 (App Router, `searchParams` as a `Promise`),
React 19, Tailwind v4, Vitest + Testing Library + user-event, Supabase
(PostgREST via `@supabase/supabase-js`).

**Spec:** `docs/superpowers/specs/2026-08-18-notes-filters-v2-design.md`

## Global Constraints

- No shadcn/ui dependency; components stay hand-rolled, variant/props-driven.
- All accent/interactive color comes from the existing `sage` Tailwind scale — no new hue.
- Light mode only, no dark mode work.
- Tags: UI-only removal. Do not touch `public.tags`, its RLS, or the finalize pipeline's tag generation/writes.
- Folders: already UI-removed in Phase 1. Do not touch `folders`/`folder_id`/`/api/folders` in this plan either.
- Dev server runs on **port 3100** in this worktree (`.env.local` sets `NEXT_PUBLIC_SITE_URL=http://localhost:3100`).
- Every query in `src/lib/notes/queries.ts` runs through the user-scoped client; RLS enforces ownership. Never add an explicit `user_id` filter in a query that already goes through that client — follow the file's existing pattern. (New tables' RLS policies, which do need `user_id`/ownership checks in their `using`/`with check` clauses, are the one place `user_id` logic belongs — same as `folders`/`tags`.)
- Migrations live in `supabase/migrations/`, named `<YYYYMMDDHHMMSS>_<snake_case_description>.sql`; the latest existing migration is `20260815010000_create_note_audio_bucket.sql`, so this plan's migration uses a later timestamp.

---

### Task 1: Migration — `subjects` table, `notes.subject_id`, `notes.opened_at`

**Files:**
- Create: `supabase/migrations/20260818120000_notes_filters_v2.sql`

**Interfaces:**
- Consumes: nothing.
- Produces: `public.subjects(id, user_id, label, created_at)` with a unique `(user_id, label)` index; `public.notes.subject_id uuid references public.subjects(id) on delete set null`; `public.notes.opened_at timestamptz` (nullable). Consumed by every later task in this plan.

- [ ] **Step 1: Write the migration**

```sql
-- Subjects: single-value-per-note classification, replacing the filtering
-- role tags used to play. One row per (user, label) so the finalize
-- pipeline can reuse an existing subject instead of minting near-duplicate
-- labels — see src/lib/finalize/pipeline.ts for how the pipeline is
-- steered toward reuse.
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null,
  created_at timestamptz not null default now()
);

create index if not exists subjects_user_id_idx on public.subjects (user_id);

-- A user shouldn't end up with two rows for the same label.
create unique index if not exists subjects_user_id_label_idx
  on public.subjects (user_id, label);

alter table public.subjects enable row level security;

create policy "subjects_select_own" on public.subjects
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "subjects_insert_own" on public.subjects
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "subjects_update_own" on public.subjects
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "subjects_delete_own" on public.subjects
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Notes: single subject per note (nullable — classification can fail or
-- be skipped, same as title/summary already can).
alter table public.notes
  add column if not exists subject_id uuid references public.subjects (id) on delete set null;

create index if not exists notes_subject_id_idx on public.notes (subject_id);

-- Unread/unlistened tracking: null until the note detail page is first
-- opened. Set once, guarded by a null-check in the app layer (see
-- src/lib/notes/queries.ts's markNoteOpened) — this column is not
-- trigger-maintained, unlike updated_at, because it must NOT be touched
-- by every update, only by the first open.
alter table public.notes
  add column if not exists opened_at timestamptz;
```

- [ ] **Step 2: Apply the migration locally**

Run: `npx supabase migration up` (or the project's existing local-DB
apply command — check `package.json` scripts for a `db:migrate` or
similar alias first; use that if present instead of the raw CLI call).
Expected: migration applies with no errors.

- [ ] **Step 3: Regenerate Supabase types if the project generates them**

Run: `grep -n "supabase gen types" package.json` — if a script exists
(e.g. `db:types`), run it now so `subjects`, `notes.subject_id`, and
`notes.opened_at` are reflected in any generated types file. If no such
script exists, skip this step (the codebase's query layer hand-writes
its own row interfaces, as seen in `src/lib/notes/queries.ts`'s
`RawNoteSummary`/`RawNoteDetail`, so generated types may not be in use).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260818120000_notes_filters_v2.sql
git commit -m "feat(db): add subjects table, notes.subject_id, notes.opened_at"
```

---

### Task 2: Remove tag filtering from the query layer

**Files:**
- Modify: `src/lib/notes/queries.ts`
- Modify: `src/lib/notes/types.ts`
- Test: `src/lib/notes/queries.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces: `ListNotesOptions` loses `tagLabels`; `listTagLabels` is deleted; `NoteSummary`/`NoteDetail` lose `tags`. Consumed by Task 3 (search route), Task 8 (gallery/UI).

- [ ] **Step 1: Update the failing/changed tests first**

In `src/lib/notes/queries.test.ts`: delete the three `it` blocks that
test `tagLabels` filtering ("filters to notes carrying any of the
selected tags", "returns nothing, without listing notes, when no note
carries the selected tags", "combines tag and search filters as an
intersection") and the entire `describe("listTagLabels", ...)` block.
Remove `listTagLabels` from the file's import line. If any other test in
this file asserts on `result.tags` for a `listNotes`/`getNote` return
value, update that assertion to not reference `.tags` (the field is
being removed from the return shape in Step 3 below).

- [ ] **Step 2: Run tests to confirm the remaining suite is red for the right reason**

Run: `npx vitest run src/lib/notes/queries.test.ts`
Expected: FAIL only on any leftover `.tags` assertions you haven't yet
updated (from Step 1) — not on missing functions. If it's already green,
proceed to Step 3 anyway (the removal itself is the change under test).

- [ ] **Step 3: Remove tag filtering and tag fields from `queries.ts`**

In `src/lib/notes/queries.ts`:
- Remove `tagLabels` from `ListNotesOptions`.
- Remove the `tagMatchingIds`/`tagNoteIds` block from `listNotes` (the
  `if (tagLabels && tagLabels.length > 0) { ... }` block and the
  `tagNoteIds` helper function entirely).
- Change `listNotes`'s select from
  `"id, title, created_at, duration_seconds, folder_id, tags(label)"` to
  `"id, title, created_at, duration_seconds, folder_id"`.
- Remove `tags: (row.tags ?? []).map((tag) => tag.label),` from the
  returned object, and remove `tags` from `RawNoteSummary`.
- Delete the `listTagLabels` export entirely.
- In `getNote`, remove the `supabase.from("tags").select("label").eq("note_id", noteId)` call from the `Promise.all`, remove `tags` from the destructure (`const [note, blocks] = await Promise.all([...])`), remove `tags: ((tags.data ?? []) as { label: string }[]).map((tag) => tag.label),` from the returned object.

- [ ] **Step 4: Remove `tags` from the shared types**

In `src/lib/notes/types.ts`, remove `tags: string[];` from both
`NoteSummary` and `NoteDetail`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/lib/notes/queries.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/notes/queries.ts src/lib/notes/types.ts src/lib/notes/queries.test.ts
git commit -m "refactor(notes): remove tag filtering from the query layer"
```

---

### Task 3: Remove tag handling from the search route

**Files:**
- Modify: `src/app/api/notes/search/route.ts`
- Test: `src/app/api/notes/search/route.test.ts`

**Interfaces:**
- Consumes: `listNotes` without `tagLabels` (Task 2).
- Produces: `GET /api/notes/search` no longer accepts repeated `tag` params. Consumed by Task 8 (gallery fetch).

- [ ] **Step 1: Update the test file**

In `src/app/api/notes/search/route.test.ts`, delete the two tests
asserting on `tag`/`tagLabels` behavior ("passes repeated tag params
through as tagLabels", "passes an empty tagLabels array when no tag
params are present"). Keep the 401 test and any non-tag search tests
as-is.

- [ ] **Step 2: Remove tag handling from the route**

In `src/app/api/notes/search/route.ts`, delete
`const tagLabels = url.searchParams.getAll("tag");` and remove
`tagLabels` from the `listNotes(supabase, { folderId, search, tagLabels })`
call (now `listNotes(supabase, { folderId, search })`). Update the
file's doc comment ("Backs the gallery's tag chip filters and full-text
search box.") to drop the tag-chip mention.

- [ ] **Step 3: Run tests**

Run: `npx vitest run src/app/api/notes/search/route.test.ts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/app/api/notes/search/route.ts src/app/api/notes/search/route.test.ts
git commit -m "refactor(api): remove tag params from notes search route"
```

---

### Task 4: Remove tag UI from the sidebar and shell

**Files:**
- Modify: `src/components/shell/sidebar.tsx`
- Modify: `src/components/shell/sidebar.test.tsx`
- Modify: `src/components/shell/app-shell.tsx`
- Modify: `src/components/shell/app-shell.test.tsx`
- Modify: `src/app/(app)/layout.tsx`
- Modify: `src/app/(app)/layout.test.tsx`

**Interfaces:**
- Consumes: nothing new.
- Produces: `SidebarProps` loses `tags`/`selectedTagIds`/`onToggleTag`; `AppShellProps` loses `tags`; sidebar renders logo/New-note/collapse/settings/account only. Consumed by nothing later (leaf of the removal chain) — but Task 8 must not re-add a sidebar filter section.

- [ ] **Step 1: Update `sidebar.test.tsx` and `app-shell.test.tsx` first**

Read both files in full. Remove every test/assertion that renders or
clicks a tag chip (e.g. `getByRole("button", { name: "biology" })`,
`aria-pressed` checks, the four/five tag-URL tests in
`app-shell.test.tsx`: "marks a chip selected...", "navigates to /notes
with the tag added...", "navigates with the tag removed...", "drops the
tags param entirely..."). Update every remaining
`render(<Sidebar ... />)`/`render(<AppShell ... />)` call to drop the
`tags`/`selectedTagIds`/`onToggleTag` props being removed in this task.
Keep the "renders the sidebar and the page content" and
"applies the grain-gradient background wrapper" tests in
`app-shell.test.tsx` — just drop their now-unused `tags={[]}` prop.

- [ ] **Step 2: Run tests to confirm removed assertions are gone, remaining ones still compile-fail**

Run: `npx vitest run src/components/shell/sidebar.test.tsx src/components/shell/app-shell.test.tsx`
Expected: FAIL — components still require the props/render the chips
you just stopped asserting on isn't the issue; the remaining failures
should be TypeScript/prop-shape mismatches once you remove the props in
Step 3, or none at all if the components tolerate extra/missing props
loosely. Either way this step is a checkpoint, not a strict gate — proceed to Step 3.

- [ ] **Step 3: Strip tag markup from `Sidebar`**

Replace `src/components/shell/sidebar.tsx`:

```tsx
"use client";

import Link from "next/link";
import { Mic01Icon, Settings01Icon, SidebarLeftIcon } from "hugeicons-react";
import { Logo } from "@/components/logo";
import { PrimaryButton } from "./primary-button";

export interface SidebarProps {
  userEmail: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function Sidebar({
  userEmail,
  collapsed,
  onToggleCollapsed,
}: SidebarProps) {
  return (
    <aside
      className={`flex h-full flex-col justify-between rounded-[var(--radius-shell)] border border-border-default bg-canvas-raised/90 p-4 shadow-sm transition-[width] duration-200 ease-out ${
        collapsed ? "w-[72px]" : "w-64"
      }`}
    >
      <div className="flex flex-col gap-5">
        <div className={`flex ${collapsed ? "justify-center" : "px-1"}`}>
          <Logo href="/notes" iconOnly={collapsed} />
        </div>

        <PrimaryButton
          as="a"
          href="/record"
          aria-label="New note"
          iconOnly={collapsed}
          className={collapsed ? "mx-auto" : "w-full"}
        >
          <Mic01Icon size={16} />
          {!collapsed && "New note"}
        </PrimaryButton>
      </div>

      <div className="flex flex-col gap-1 border-t border-border-default pt-3">
        <button
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggleCollapsed}
          className={`grid h-8 items-center rounded-lg text-stone-400 transition-colors duration-200 ease-out hover:bg-sage-50 hover:text-sage-700 ${
            collapsed ? "w-8 place-items-center justify-self-center" : "grid-cols-[1rem_1fr] gap-2 px-2"
          }`}
        >
          <SidebarLeftIcon size={16} />
          {!collapsed && <span className="text-sm">Collapse</span>}
        </button>
        <Link
          href="/settings"
          aria-label="Settings"
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-stone-600 transition-colors duration-200 ease-out hover:bg-sage-50 hover:text-sage-800"
        >
          <Settings01Icon size={16} />
          {!collapsed && "Settings"}
        </Link>
        {!collapsed && (
          <p className="truncate px-2 text-xs text-stone-400">{userEmail}</p>
        )}
      </div>
    </aside>
  );
}
```

(`TagChip` and `attachAvatarGroupHover` imports are dropped. Leave
`src/components/shell/tag-chip.tsx` and `tag-chip-hover.ts` on disk for
now — Task 5 removes them once nothing imports them, so a mid-task
`grep` for other consumers doesn't have to happen twice.)

- [ ] **Step 4: Strip tag/URL logic from `AppShell`**

Replace `src/components/shell/app-shell.tsx`:

```tsx
// src/components/shell/app-shell.tsx
"use client";

import { useState } from "react";
import { Sidebar } from "./sidebar";

export interface AppShellProps {
  userEmail: string;
  children: React.ReactNode;
}

export function AppShell({ userEmail, children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="folia-grain-bg h-dvh w-full overflow-hidden">
      <div className="mx-auto flex h-full w-full max-w-[1400px] gap-4 p-4">
        <Sidebar
          userEmail={userEmail}
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((v) => !v)}
        />
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto rounded-[var(--radius-shell)] border border-border-default bg-canvas-raised/60 p-6 shadow-sm">
          {children}
        </main>
      </div>
    </div>
  );
}
```

`useRouter`/`useSearchParams` are dropped entirely — `AppShell` no
longer reads or writes the URL. If a build-time Suspense boundary was
added around `<AppShell>` in `(app)/layout.tsx` purely for
`useSearchParams` (check via `grep -n "Suspense" "src/app/(app)/layout.tsx"`),
remove it in Step 5 too, since nothing in this component tree calls
`useSearchParams` anymore.

- [ ] **Step 5: Stop fetching tags in the layout**

Replace `src/app/(app)/layout.tsx`:

```tsx
// src/app/(app)/layout.tsx
import { getCurrentUser } from "@/lib/supabase/server";
import { AppShell } from "@/components/shell/app-shell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  return <AppShell userEmail={user?.email ?? ""}>{children}</AppShell>;
}
```

- [ ] **Step 6: Run the shell/layout tests**

Run: `npx vitest run src/components/shell/sidebar.test.tsx src/components/shell/app-shell.test.tsx "src/app/(app)/layout.test.tsx"`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/components/shell/sidebar.tsx src/components/shell/sidebar.test.tsx src/components/shell/app-shell.tsx src/components/shell/app-shell.test.tsx src/app/\(app\)/layout.tsx src/app/\(app\)/layout.test.tsx
git commit -m "refactor(shell): remove tag chip filtering from sidebar and shell"
```

---

### Task 5: Delete now-unused tag-chip components and display markup

**Files:**
- Delete: `src/components/shell/tag-chip.tsx`
- Delete: `src/components/shell/tag-chip-hover.ts`
- Modify: `src/components/notes/gallery.tsx`
- Modify: `src/components/notes/note-editor.tsx`
- Modify: `src/components/notes/note-editor.test.tsx` (only if it asserts on tag rendering — check first)
- Modify: `src/components/record/finalized-note.tsx`

**Interfaces:**
- Consumes: `NoteSummary`/`NoteDetail` without `tags` (Task 2).
- Produces: no tag display anywhere in the notes UI. Leaf of the removal chain.

- [ ] **Step 1: Confirm the tag-chip files have no remaining consumers**

Run: `grep -rln "tag-chip" src` — expect zero matches after Task 4's
sidebar rewrite. If any file still imports `TagChip` or
`attachAvatarGroupHover`, stop and fix that file first (it was missed
in Task 4).

- [ ] **Step 2: Delete the tag-chip components**

```bash
git rm src/components/shell/tag-chip.tsx src/components/shell/tag-chip-hover.ts
```

(If either file has its own test file — check with
`ls src/components/shell/tag-chip*.test.*` — remove that too via the
same `git rm`.)

- [ ] **Step 3: Remove tag display from `gallery.tsx`**

In `src/components/notes/gallery.tsx`, delete the tag list block inside
`NoteCard`:

```tsx
          {note.tags.length > 0 && (
            <ul className="flex flex-wrap justify-end gap-1.5">
              {note.tags.slice(0, 3).map((tag) => (
                <li
                  key={tag}
                  className="rounded-full bg-sage-100 px-2.5 py-0.5 text-[11px] text-sage-800 transition-colors duration-200 ease-out group-hover:bg-sage-200"
                >
                  {tag}
                </li>
              ))}
            </ul>
          )}
```

and change the wrapping
`<div className="mt-4 flex items-end justify-between gap-3">` to just
render `formatDate(note.createdAt)` without the now-empty flex-between
layout (`<p className="tnum mt-4 text-xs text-stone-400">{formatDate(note.createdAt)}</p>`
is sufficient — the flex/justify-between was only there to place the
date and tags on opposite ends).

(Do **not** remove `selectedTags`/`hasTags`/the `tags` fetch param from
`gallery.tsx` in this task — those are the URL/fetch plumbing that Task
8 repurposes for the new filter set, not tag *display*, which is what
this task removes. Leave them as dead-but-still-compiling code for now;
Task 8 replaces them wholesale.)

- [ ] **Step 4: Remove tag display from `note-editor.tsx`**

Read `src/components/notes/note-editor.tsx` around line 173 (the
`note.tags.length > 0` block found via the earlier grep) and delete
that block along with its wrapping container, following the same
pattern as Step 3 — read the surrounding JSX first since this file
wasn't fully reproduced in this plan, and remove only the tag-rendering
block, leaving sibling content (title, blocks, etc.) untouched.

- [ ] **Step 5: Remove tag display from `finalized-note.tsx`**

Read `src/components/record/finalized-note.tsx` around lines 71-85 (the
`note.tags && note.tags.length > 0` block) and delete that block and
its `<h3 id="tags-heading">`/`aria-labelledby="tags-heading"` wrapper.
This component renders a `FinalizedNote` (the finalize-pipeline output,
which still has `.tags` — Part 1 of the spec only removes *display*,
not the finalize pipeline's tag generation), so `note.tags` still
type-checks; this step only removes the JSX that renders it, not the
field itself. Line 193's `tags: "the topics",` (likely a labels/copy
map for a different UI, e.g. a loading-state label) — leave that line
alone unless it is dead code with no other reference; check with
`grep -n "the topics" -r src` before touching it.

- [ ] **Step 6: Run affected tests**

Run: `npx vitest run src/components/notes/gallery.test.tsx src/components/notes/note-editor.test.tsx src/components/record/finalized-note.test.tsx`
(skip any path in that list that doesn't exist — check with `ls` first)
Expected: PASS. If `note-editor.test.tsx` or `finalized-note.test.tsx`
assert on rendered tag text, delete those specific assertions (not the
whole test) per the same pattern as Task 4's test updates.

- [ ] **Step 7: Commit**

```bash
git add -A src/components/shell/tag-chip.tsx src/components/shell/tag-chip-hover.ts src/components/notes/gallery.tsx src/components/notes/note-editor.tsx src/components/record/finalized-note.tsx
git commit -m "refactor(notes): remove tag display from cards, editor, and finalized-note view"
```

---

### Task 6: Subject classification — types, stub generator, pipeline wiring

**Files:**
- Modify: `src/lib/finalize/types.ts`
- Modify: `src/lib/finalize/generators.ts`
- Modify: `src/lib/finalize/pipeline.ts`
- Test: `src/lib/finalize/generators.test.ts`
- Test: `src/lib/finalize/pipeline.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces: `FinalizeInput.existingSubjects?: string[]`; `FinalizedNote.subject: string | null`; `generateSubjectStub: Generator<string>`. Consumed by Task 7 (LLM wiring), Task 8 (save.ts resolving the label to a `subject_id`).

- [ ] **Step 1: Extend the shared types**

In `src/lib/finalize/types.ts`:

```ts
export interface FinalizeInput {
  transcript: string;
  blocks?: StructuredBlock[];
  todos?: RawTodo[];
  /** The user's existing subject vocabulary, so classification reuses a label instead of always minting a new one. */
  existingSubjects?: string[];
}
```

Add `"subject"` to `FinalizationArtifact`:

```ts
export type FinalizationArtifact =
  | "title"
  | "summary"
  | "tags"
  | "subject"
  | "studyGuide"
  | "flashcards";
```

Add `subject: string | null;` to `FinalizedNote`, placed after `tags`:

```ts
export interface FinalizedNote {
  title: string | null;
  summary: string | null;
  tags: string[] | null;
  subject: string | null;
  todos: FinalizedTodo[];
  educational: EducationalVerdict;
  studyGuide: StudyGuide | null;
  flashcards: Flashcard[] | null;
  errors: FinalizationError[];
}
```

- [ ] **Step 2: Write the failing generator test**

Add to `src/lib/finalize/generators.test.ts` (match whatever
`describe`/import style the file already uses — read it first if it's
not a flat file of `it` blocks per generator):

```ts
describe("generateSubjectStub", () => {
  it("reuses an existing subject when the transcript's dominant topic matches one", async () => {
    const result = await generateSubjectStub({
      transcript:
        "Today we're going to look at derivatives and the chain rule. The chain rule lets us differentiate composite functions.",
      existingSubjects: ["Calculus", "History"],
    });
    expect(result).toBe("Calculus");
  });

  it("proposes a new subject when nothing in the existing list fits", async () => {
    const result = await generateSubjectStub({
      transcript:
        "Grocery list for the week: milk, eggs, bread, and coffee filters.",
      existingSubjects: ["Calculus", "History"],
    });
    expect(result).not.toBe("Calculus");
    expect(result).not.toBe("History");
    expect(result.length).toBeGreaterThan(0);
  });

  it("proposes a subject from the dominant topic when there is no existing vocabulary", async () => {
    const result = await generateSubjectStub({
      transcript: "The mitochondria is the powerhouse of the cell. Mitochondria produce ATP.",
      existingSubjects: [],
    });
    expect(result.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/lib/finalize/generators.test.ts`
Expected: FAIL — `generateSubjectStub` is not exported.

- [ ] **Step 4: Implement `generateSubjectStub`**

Add to `src/lib/finalize/generators.ts`, after `generateTagsStub` (reuses
the same stemmed-word-frequency machinery `generateTagsStub` already
has in scope):

```ts
/**
 * Picks the single dominant topic word (by stemmed frequency, same
 * extraction `generateTagsStub` uses) and, if it case-insensitively
 * matches — or is a substring of — one of the caller's existing subject
 * labels, reuses that label verbatim. Otherwise proposes the dominant
 * word, capitalized, as a new subject. This mirrors the LLM version's
 * reuse-first contract (src/lib/finalize/llm.ts) at extractive-stub
 * fidelity.
 */
export const generateSubjectStub: Generator<string> = async (input) => {
  const existing = input.existingSubjects ?? [];
  const stems = new Map<string, { count: number; forms: Map<string, number> }>();

  for (const word of input.transcript.toLowerCase().match(/\p{L}[\p{L}\p{N}'-]{3,}/gu) ?? []) {
    if (STOPWORDS.has(word)) continue;
    const key = stemWord(word);
    const entry = stems.get(key) ?? { count: 0, forms: new Map() };
    entry.count += 1;
    entry.forms.set(word, (entry.forms.get(word) ?? 0) + 1);
    stems.set(key, entry);
  }

  const ranked = [...stems.entries()].sort(
    (a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]),
  );
  if (ranked.length === 0) return existing[0] ?? "General";

  const dominant = mostCommon(ranked[0][1].forms);

  const reuse = existing.find(
    (label) =>
      label.toLowerCase() === dominant.toLowerCase() ||
      label.toLowerCase().includes(dominant.toLowerCase()) ||
      dominant.toLowerCase().includes(label.toLowerCase()),
  );
  if (reuse) return reuse;

  return dominant.charAt(0).toUpperCase() + dominant.slice(1);
};
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/lib/finalize/generators.test.ts`
Expected: PASS.

- [ ] **Step 6: Wire `generateSubject` into the pipeline**

In `src/lib/finalize/pipeline.ts`:

```ts
import {
  generateFlashcardsStub,
  generateStudyGuideStub,
  generateSummaryStub,
  generateSubjectStub,
  generateTagsStub,
  generateTitleStub,
  type Generator,
} from "./generators";
```

```ts
export interface FinalizeOverrides {
  generateTitle?: Generator<string>;
  generateSummary?: Generator<string>;
  generateTags?: Generator<string[]>;
  generateSubject?: Generator<string>;
  generateStudyGuide?: Generator<StudyGuide>;
  generateFlashcards?: Generator<Flashcard[]>;
}
```

In `finalizeNote`, add the default and thread it through:

```ts
  const {
    generateTitle = generateTitleStub,
    generateSummary = generateSummaryStub,
    generateTags = generateTagsStub,
    generateSubject = generateSubjectStub,
    generateStudyGuide = generateStudyGuideStub,
    generateFlashcards = generateFlashcardsStub,
  } = overrides;
```

Update the short-transcript early return to include `subject: null`:

```ts
    return {
      title: null,
      summary: null,
      tags: null,
      subject: null,
      todos,
      educational,
      studyGuide: null,
      flashcards: null,
      errors,
    };
```

Add `subject` to the concurrent `Promise.all` run and the final return:

```ts
  const [title, summary, tags, subject, studyGuide, flashcards] = await Promise.all([
    run("title", generateTitle),
    run("summary", generateSummary),
    run("tags", generateTags),
    run("subject", generateSubject),
    educational.isEducational
      ? run("studyGuide", generateStudyGuide)
      : Promise.resolve(null),
    educational.isEducational
      ? run("flashcards", generateFlashcards)
      : Promise.resolve(null),
  ]);

  return {
    title: emptyToNull(title),
    summary: emptyToNull(summary),
    tags: tags && tags.length > 0 ? tags : null,
    subject: emptyToNull(subject),
    todos,
    educational,
    studyGuide: studyGuide && studyGuide.sections.length > 0 ? studyGuide : null,
    flashcards: flashcards && flashcards.length > 0 ? flashcards : null,
    errors,
  };
```

`run("subject", generateSubject)` receives `normalized`, which already
carries `existingSubjects` through from the caller's `input` — no change
needed to how `normalized` is built (`const normalized: FinalizeInput = { ...input, transcript, blocks };` already spreads it).

- [ ] **Step 7: Update `pipeline.test.ts` for the new field**

Read `src/lib/finalize/pipeline.test.ts` in full. Every test that
constructs expected `FinalizedNote` objects or asserts on the pipeline's
return needs a `subject` field added — either passing a
`generateSubject` override (matching how the file already overrides
`generateTags`, etc.) or asserting `subject: null` where the transcript
is too short / no override is given (the stub will run by default, so
assert whatever the stub actually produces, or pass an explicit
`generateSubject: async () => "Test Subject"` override for
determinism — prefer the override, matching this file's existing style
for `generateTags`/`generateTitle`).

- [ ] **Step 8: Run the pipeline test suite**

Run: `npx vitest run src/lib/finalize/pipeline.test.ts`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/lib/finalize/types.ts src/lib/finalize/generators.ts src/lib/finalize/pipeline.ts src/lib/finalize/generators.test.ts src/lib/finalize/pipeline.test.ts
git commit -m "feat(finalize): add subject classification to the finalization pipeline"
```

---

### Task 7: Subject classification — LLM-backed generator

**Files:**
- Modify: `src/lib/finalize/llm.ts`
- Test: `src/lib/finalize/llm.test.ts`

**Interfaces:**
- Consumes: `generateSubjectStub` (Task 6), `FinalizeInput.existingSubjects` (Task 6).
- Produces: `resolveFinalizeOverrides()` includes `generateSubject` when a Groq key is configured. Consumed by `src/app/api/notes/finalize/route.ts` (Task 8, unchanged call site — it already passes through whatever `resolveFinalizeOverrides()` returns).

- [ ] **Step 1: Read the existing LLM test file**

Read `src/lib/finalize/llm.test.ts` in full to match its mocking
conventions (fetch mocking, `LlmEnv`/`LlmDeps` construction) before
adding to it.

- [ ] **Step 2: Write the failing test**

Add a test matching the file's existing per-artifact test shape (model
it on however `generateTagsWithLlm` / the tags fallback is tested there)
that asserts: (a) with a mocked successful chat completion response
containing a subject label, `resolveFinalizeOverrides(env, deps).generateSubject`
returns that label; (b) with a mocked failing/erroring fetch,
`generateSubject` falls back to `generateSubjectStub`'s output instead
of throwing (same fallback contract as the other three LLM generators).

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/lib/finalize/llm.test.ts`
Expected: FAIL — `generateSubject` is not present on the overrides object.

- [ ] **Step 4: Implement `generateSubjectWithLlm`**

In `src/lib/finalize/llm.ts`:

```ts
import {
  generateSummaryStub,
  generateSubjectStub,
  generateTagsStub,
  generateTitleStub,
  type Generator,
} from "./generators";
```

Add the instruction constant near `TAGS_INSTRUCTION`:

```ts
const SUBJECT_INSTRUCTION_TEMPLATE = (existing: string[]) =>
  existing.length > 0
    ? `Classify this transcript's single main subject. Prefer reusing one of these existing subjects if it genuinely fits: ${existing.join(", ")}. ` +
      "If none of them fit, propose one new short subject name instead (1-3 words, Title Case). " +
      "Respond with exactly one subject name and nothing else — no explanation, no punctuation."
    : "Classify this transcript's single main subject as one short name (1-3 words, Title Case). " +
      "Respond with exactly one subject name and nothing else — no explanation, no punctuation.";
```

Add `generateSubject: withFallback(generateSubjectWithLlm, generateSubjectStub),`
to the returned overrides object in `resolveFinalizeOverrides`:

```ts
  return {
    generateTitle: withFallback(generateTitleWithLlm, generateTitleStub),
    generateSummary: withFallback(generateSummaryWithLlm, generateSummaryStub),
    generateTags: withFallback(generateTagsWithLlm, generateTagsStub),
    generateSubject: withFallback(generateSubjectWithLlm, generateSubjectStub),
  };
```

Add the generator function next to `generateTagsWithLlm`:

```ts
  async function generateSubjectWithLlm(input: FinalizeInput): Promise<string> {
    const instruction = SUBJECT_INSTRUCTION_TEMPLATE(input.existingSubjects ?? []);
    const raw = await complete(instruction, input);
    const firstLine = raw.split("\n")[0] ?? raw;
    const subject = firstLine
      .replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, "")
      .replace(/^\d+[.)]\s*/, "")
      .replace(/\s+/g, " ")
      .replace(/[.!?]+$/, "")
      .trim();
    if (!subject) throw new Error("Generation model returned an empty subject.");
    if (subject.split(/\s+/).length > 5) {
      throw new Error("Generation model returned an unusably long subject.");
    }
    return subject;
  }
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/lib/finalize/llm.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/finalize/llm.ts src/lib/finalize/llm.test.ts
git commit -m "feat(finalize): add LLM-backed subject classification with reuse-first prompting"
```

---

### Task 8: Fetch existing subjects before finalizing; resolve subject_id on save

**Files:**
- Modify: `src/lib/notes/queries.ts`
- Modify: `src/app/api/notes/finalize/route.ts`
- Modify: `src/lib/notes/save.ts`
- Test: `src/lib/notes/queries.test.ts`
- Test: `src/app/api/notes/finalize/route.test.ts`
- Test: `src/lib/notes/save.test.ts`

**Interfaces:**
- Consumes: `generateSubject` override (Task 7), `subjects` table (Task 1).
- Produces: `listSubjectLabels(supabase): Promise<{ id: string; label: string }[]>` (consumed by Task 10, the filter bar); `saveFinalizedNote` sets `notes.subject_id` by find-or-create against `public.subjects`. Leaf for the finalize/save path.

- [ ] **Step 1: Write the failing `listSubjectLabels` test**

Add to `src/lib/notes/queries.test.ts`, a new `describe` block near the
(now-deleted, per Task 2) former `listTagLabels` location:

```ts
describe("listSubjectLabels", () => {
  it("returns subjects ordered alphabetically with their ids", async () => {
    const subjects = builder(
      ok([
        { id: "s-2", label: "History" },
        { id: "s-1", label: "Calculus" },
      ]),
    );

    await expect(listSubjectLabels(client({ subjects }))).resolves.toEqual([
      { id: "s-1", label: "Calculus" },
      { id: "s-2", label: "History" },
    ]);
  });

  it("surfaces a query failure", async () => {
    const subjects = builder({ data: null, error: { message: "boom" } });

    await expect(listSubjectLabels(client({ subjects }))).rejects.toThrow("boom");
  });
});
```

Add `listSubjectLabels` to the file's import line from `./queries`. If
the test file's `client()` test helper takes an explicit map of table
name → builder (as the `tags`/`notes` usage elsewhere in this file
implies), add `"subjects"` as a table this helper supports — mirror
exactly how `"tags"` is already wired into that helper.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/notes/queries.test.ts`
Expected: FAIL — `listSubjectLabels` is not exported.

- [ ] **Step 3: Implement `listSubjectLabels`**

Add to `src/lib/notes/queries.ts`, near `listFolders`:

```ts
export interface SubjectOption {
  id: string;
  label: string;
}

/** The filter bar's Subject options: every subject the user's notes have been classified into. */
export async function listSubjectLabels(
  supabase: SupabaseClient,
): Promise<SubjectOption[]> {
  const { data, error } = await supabase
    .from("subjects")
    .select("id, label")
    .order("label", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as SubjectOption[];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/notes/queries.test.ts`
Expected: PASS.

- [ ] **Step 5: Fetch existing subjects in the finalize route**

In `src/app/api/notes/finalize/route.ts`, fetch the user's subject
vocabulary before calling `finalizeNote` so the pipeline can reuse a
label:

```ts
import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { finalizeNote } from "@/lib/finalize";
import { resolveFinalizeOverrides } from "@/lib/finalize/llm";
import { listSubjectLabels } from "@/lib/notes/queries";
import {
  parseRawTodos,
  parseStructuredBlocks,
} from "@/lib/structure/parse";
```

```ts
  try {
    const supabase = await createServerSupabaseClient();
    const existingSubjects = (await listSubjectLabels(supabase)).map((s) => s.label);

    const note = await finalizeNote(
      {
        transcript,
        blocks: parseStructuredBlocks(blocks),
        todos: parseRawTodos(todos),
        existingSubjects,
      },
      resolveFinalizeOverrides(),
    );

    return Response.json({ note });
  } catch (error) {
    console.error("Note finalization failed", error);
    return Response.json(
      { error: "We couldn't finish this note. Your transcript is safe — try again." },
      { status: 500 },
    );
  }
```

(This changes the route from not needing a Supabase client at all to
needing one just for `listSubjectLabels` — add the
`createServerSupabaseClient` import/call as shown; the rest of the
route's body, including its error handling, is otherwise unchanged.)

- [ ] **Step 6: Update the finalize route test**

Read `src/app/api/notes/finalize/route.test.ts` in full. Add a mock for
`@/lib/notes/queries`'s `listSubjectLabels` (returning e.g.
`[{ id: "s-1", label: "Calculus" }]`) alongside its existing
`createServerSupabaseClient`/`getCurrentUser` mocks, and a mock for
`finalizeNote` (or whatever it already mocks) asserting `finalizeNote`
was called with `existingSubjects: ["Calculus"]` in its input. Add
`createServerSupabaseClient` to the `@/lib/supabase/server` mock if not
already present there.

- [ ] **Step 7: Run the finalize route test**

Run: `npx vitest run src/app/api/notes/finalize/route.test.ts`
Expected: PASS.

- [ ] **Step 8: Write the failing save test**

Read `src/lib/notes/save.test.ts` in full first, to match its
`builder`/`client` mock conventions (same helpers `queries.test.ts`
uses, per this codebase's pattern). Add:

```ts
  it("reuses an existing subject row when the label already exists for this user", async () => {
    const notes = builder(ok([{ id: "note-1" }]));
    const subjects = builder(ok([{ id: "subject-1" }]));

    await saveFinalizedNote(
      client({ notes, note_blocks: builder(ok([])), tags: builder(ok([])), subjects }),
      {
        userId: "user-1",
        transcript: "hello",
        blocks: [],
        finalizedNote: { ...emptyFinalizedNote, subject: "Calculus" },
      },
    );

    expect(callsTo(notes, "update")).toContainEqual([{ subject_id: "subject-1" }]);
  });

  it("creates a new subject row when the label doesn't exist yet for this user", async () => {
    const notes = builder(ok([{ id: "note-1" }]));
    const subjects = builder(ok([]), ok([{ id: "subject-2" }]));

    await saveFinalizedNote(
      client({ notes, note_blocks: builder(ok([])), tags: builder(ok([])), subjects }),
      {
        userId: "user-1",
        transcript: "hello",
        blocks: [],
        finalizedNote: { ...emptyFinalizedNote, subject: "New Topic" },
      },
    );

    expect(callsTo(subjects, "insert")).toContainEqual([
      { user_id: "user-1", label: "New Topic" },
    ]);
    expect(callsTo(notes, "update")).toContainEqual([{ subject_id: "subject-2" }]);
  });

  it("records a warning, not a thrown error, when subject resolution fails", async () => {
    const notes = builder(ok([{ id: "note-1" }]));
    const subjects = builder({ data: null, error: { message: "boom" } });

    const result = await saveFinalizedNote(
      client({ notes, note_blocks: builder(ok([])), tags: builder(ok([])), subjects }),
      {
        userId: "user-1",
        transcript: "hello",
        blocks: [],
        finalizedNote: { ...emptyFinalizedNote, subject: "Calculus" },
      },
    );

    expect(result.warnings).toContain("This note's subject couldn't be saved.");
  });
```

Add an `emptyFinalizedNote` fixture near the top of the file if one
doesn't already exist (check first — the existing tag-save tests likely
already construct a full `FinalizedNote`; reuse that fixture and spread
`subject` onto it rather than duplicating one, matching whatever pattern
is already there).

- [ ] **Step 9: Run test to verify it fails**

Run: `npx vitest run src/lib/notes/save.test.ts`
Expected: FAIL — no subject resolution exists yet.

- [ ] **Step 10: Implement subject resolution in `saveFinalizedNote`**

In `src/lib/notes/save.ts`, add a `resolveSubjectId` helper and call it
after the note row is inserted:

```ts
export async function saveFinalizedNote(
  supabase: SupabaseClient,
  input: SaveNoteInput,
): Promise<SaveNoteResult> {
  const { userId, transcript, blocks, finalizedNote, durationSeconds, audioUrl, folderId } =
    input;

  const { data: noteRow, error: noteError } = await supabase
    .from("notes")
    .insert({
      user_id: userId,
      title: finalizedNote.title ?? "Untitled note",
      duration_seconds: durationSeconds ?? null,
      audio_url: audioUrl ?? null,
      folder_id: folderId ?? null,
    })
    .select("id")
    .single();

  if (noteError || !noteRow) {
    throw new SaveNoteError(
      noteError?.message ?? "Could not save this note.",
    );
  }

  const noteId = noteRow.id as string;
  const warnings: string[] = [];

  const blockRows = buildBlockRows({ transcript, blocks, finalizedNote, noteId });

  if (blockRows.length > 0) {
    const { error: blocksError } = await supabase
      .from("note_blocks")
      .insert(blockRows);
    if (blocksError) {
      warnings.push(
        "Some of this note's content couldn't be saved. The note itself is safe.",
      );
    }
  }

  const tags = (finalizedNote.tags ?? []).filter((tag) => tag.trim().length > 0);
  if (tags.length > 0) {
    const { error: tagsError } = await supabase
      .from("tags")
      .insert(tags.map((label) => ({ note_id: noteId, label })));
    if (tagsError) {
      warnings.push("Some topic tags couldn't be saved.");
    }
  }

  if (finalizedNote.subject && finalizedNote.subject.trim()) {
    try {
      const subjectId = await resolveSubjectId(supabase, userId, finalizedNote.subject.trim());
      const { error: subjectError } = await supabase
        .from("notes")
        .update({ subject_id: subjectId })
        .eq("id", noteId);
      if (subjectError) throw new Error(subjectError.message);
    } catch {
      warnings.push("This note's subject couldn't be saved.");
    }
  }

  return { noteId, warnings };
}

/**
 * Finds the user's existing subject row for this label, or creates one.
 * Two round trips (select, then insert-on-miss) rather than a single
 * upsert: the unique `(user_id, label)` index still guards against a
 * race inserting a duplicate, but a plain select-then-insert keeps the
 * happy path (label already exists) a single read, matching how this
 * file already treats tags/blocks as separate, independently-failable
 * writes rather than one large transaction.
 */
async function resolveSubjectId(
  supabase: SupabaseClient,
  userId: string,
  label: string,
): Promise<string> {
  const { data: existing, error: selectError } = await supabase
    .from("subjects")
    .select("id")
    .eq("user_id", userId)
    .eq("label", label)
    .maybeSingle();

  if (selectError) throw new Error(selectError.message);
  if (existing) return (existing as { id: string }).id;

  const { data: created, error: insertError } = await supabase
    .from("subjects")
    .insert({ user_id: userId, label })
    .select("id")
    .single();

  if (insertError || !created) {
    throw new Error(insertError?.message ?? "Could not create subject.");
  }
  return (created as { id: string }).id;
}
```

- [ ] **Step 11: Run test to verify it passes**

Run: `npx vitest run src/lib/notes/save.test.ts`
Expected: PASS.

- [ ] **Step 12: Run the full test suite to catch fallout**

Run: `npm run test`
Expected: PASS.

- [ ] **Step 13: Commit**

```bash
git add src/lib/notes/queries.ts src/lib/notes/queries.test.ts src/app/api/notes/finalize/route.ts src/app/api/notes/finalize/route.test.ts src/lib/notes/save.ts src/lib/notes/save.test.ts
git commit -m "feat(notes): resolve and persist subject_id on note save"
```

---

### Task 9: Duration buckets, Recently-edited, Unread — query-layer filtering

**Files:**
- Modify: `src/lib/notes/queries.ts`
- Test: `src/lib/notes/queries.test.ts`

**Interfaces:**
- Consumes: `notes.subject_id`, `notes.opened_at` (Task 1).
- Produces:
  ```ts
  export type DurationBucket = "short" | "medium" | "long";
  export interface ListNotesOptions {
    folderId?: string | null;
    search?: string | null;
    subjectId?: string | null;
    durationBucket?: DurationBucket | null;
    recentlyEdited?: boolean | null;
    unreadOnly?: boolean | null;
  }
  export async function markNoteOpened(supabase: SupabaseClient, noteId: string): Promise<void>;
  ```
  Consumed by Task 10 (search route), Task 12 (note detail page for
  `markNoteOpened`).

- [ ] **Step 1: Write the failing tests**

Add to `src/lib/notes/queries.test.ts`, inside `describe("listNotes", ...)`:

```ts
  it("filters to a subject when one is selected", async () => {
    const notes = builder(ok([summaryRow]));
    const blocks = builder(ok([]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      subjectId: "subject-1",
    });

    expect(callsTo(notes, "eq")).toContainEqual(["subject_id", "subject-1"]);
  });

  it("filters to notes edited in the last 7 days when recentlyEdited is set", async () => {
    const notes = builder(ok([summaryRow]));
    const blocks = builder(ok([]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      recentlyEdited: true,
    });

    expect(callsTo(notes, "gte")[0][0]).toBe("updated_at");
  });

  it("filters to unopened notes when unreadOnly is set", async () => {
    const notes = builder(ok([summaryRow]));
    const blocks = builder(ok([]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      unreadOnly: true,
    });

    expect(callsTo(notes, "is")).toContainEqual(["opened_at", null]);
  });

  it("buckets notes by duration terciles computed over the user's full note set", async () => {
    // Durations: 10, 20, 30, 40, 50, 60 seconds — terciles split at the
    // 33rd/67th percentile: short = [10,20], medium = [30,40], long = [50,60].
    const durations = builder(
      ok([
        { duration_seconds: 10 },
        { duration_seconds: 20 },
        { duration_seconds: 30 },
        { duration_seconds: 40 },
        { duration_seconds: 50 },
        { duration_seconds: 60 },
      ]),
    );
    const notes = builder(durations.responses[0], ok([summaryRow]));
    const blocks = builder(ok([]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      durationBucket: "short",
    });

    // First query reads all durations to compute bucket bounds, second
    // query applies the resulting lte() bound.
    expect(callsTo(notes, "lte")).toContainEqual(["duration_seconds", 20]);
  });
```

Add near the file's other fixtures (or reuse whatever `summaryRow`
fixture the existing `listNotes` tests already define — read the file's
top for it first rather than redefining it).

Add a new `describe("markNoteOpened", ...)` block:

```ts
describe("markNoteOpened", () => {
  it("sets opened_at when the note has not been opened yet", async () => {
    const notes = builder(ok([{ opened_at: null }]), ok([{}]));

    await markNoteOpened(client({ notes }), "note-1");

    expect(callsTo(notes, "update")[0][0]).toHaveProperty("opened_at");
  });

  it("does nothing when the note was already opened", async () => {
    const notes = builder(ok([{ opened_at: "2026-08-01T00:00:00Z" }]));

    await markNoteOpened(client({ notes }), "note-1");

    expect(callsTo(notes, "update")).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/notes/queries.test.ts`
Expected: FAIL — none of `subjectId`/`durationBucket`/`recentlyEdited`/`unreadOnly`/`markNoteOpened` exist yet.

- [ ] **Step 3: Implement the new filters and `markNoteOpened`**

In `src/lib/notes/queries.ts`, update `ListNotesOptions` and `listNotes`:

```ts
export type DurationBucket = "short" | "medium" | "long";

export interface ListNotesOptions {
  folderId?: string | null;
  search?: string | null;
  subjectId?: string | null;
  durationBucket?: DurationBucket | null;
  recentlyEdited?: boolean | null;
  unreadOnly?: boolean | null;
}

const RECENTLY_EDITED_WINDOW_DAYS = 7;

export async function listNotes(
  supabase: SupabaseClient,
  { folderId, search, subjectId, durationBucket, recentlyEdited, unreadOnly }: ListNotesOptions = {},
): Promise<NoteSummary[]> {
  const term = toTsQuery(search ?? "");

  let matchingIds: string[] | null = null;
  if (term) {
    matchingIds = await searchNoteIds(supabase, term);
    if (matchingIds.length === 0) return [];
  }

  let durationRange: { min: number | null; max: number | null } | null = null;
  if (durationBucket) {
    durationRange = await durationBucketRange(supabase, durationBucket);
  }

  let query = supabase
    .from("notes")
    .select("id, title, created_at, duration_seconds, folder_id")
    .order("created_at", { ascending: false });

  if (folderId) query = query.eq("folder_id", folderId);
  if (matchingIds) query = query.in("id", matchingIds);
  if (subjectId) query = query.eq("subject_id", subjectId);
  if (recentlyEdited) {
    const since = new Date();
    since.setDate(since.getDate() - RECENTLY_EDITED_WINDOW_DAYS);
    query = query.gte("updated_at", since.toISOString());
  }
  if (unreadOnly) query = query.is("opened_at", null);
  if (durationRange) {
    if (durationRange.min !== null) query = query.gte("duration_seconds", durationRange.min);
    if (durationRange.max !== null) query = query.lte("duration_seconds", durationRange.max);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as RawNoteSummary[];
  const snippets = await fetchSnippets(
    supabase,
    rows.map((row) => row.id),
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    snippet: snippets.get(row.id) ?? null,
    createdAt: row.created_at,
    durationSeconds: row.duration_seconds,
    folderId: row.folder_id,
  }));
}

/**
 * Computes the (min, max] duration bounds for one of the three terciles
 * over the user's full set of timed notes — not the currently-filtered
 * subset, so the buckets reflect the user's overall recording habits
 * regardless of which other filters are active. Notes with a null
 * duration are excluded from the percentile calculation entirely (they
 * can't be bucketed).
 */
async function durationBucketRange(
  supabase: SupabaseClient,
  bucket: DurationBucket,
): Promise<{ min: number | null; max: number | null }> {
  const { data, error } = await supabase
    .from("notes")
    .select("duration_seconds")
    .not("duration_seconds", "is", null);

  if (error) throw new Error(error.message);

  const durations = ((data ?? []) as { duration_seconds: number }[])
    .map((row) => row.duration_seconds)
    .sort((a, b) => a - b);

  if (durations.length === 0) return { min: null, max: null };

  const p33 = percentile(durations, 1 / 3);
  const p67 = percentile(durations, 2 / 3);

  if (bucket === "short") return { min: null, max: p33 };
  if (bucket === "medium") return { min: p33, max: p67 };
  return { min: p67, max: null };
}

/** Linear-interpolation percentile over an already-sorted array. */
function percentile(sorted: number[], p: number): number {
  if (sorted.length === 1) return sorted[0];
  const index = p * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

/**
 * Marks a note as opened, once. Guarded by reading `opened_at` first so
 * repeat views of the same note don't keep rewriting the column — unlike
 * `updated_at`, this is not trigger-maintained, because it must only be
 * set the first time, not on every note mutation.
 */
export async function markNoteOpened(
  supabase: SupabaseClient,
  noteId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from("notes")
    .select("opened_at")
    .eq("id", noteId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data || (data as { opened_at: string | null }).opened_at) return;

  const { error: updateError } = await supabase
    .from("notes")
    .update({ opened_at: new Date().toISOString() })
    .eq("id", noteId);

  if (updateError) throw new Error(updateError.message);
}
```

Remove `folder_id, tags(label)` remnants if Task 2 left the select as
`"id, title, created_at, duration_seconds, folder_id"` already — this
step's select string is identical to Task 2's, just shown again here
for the full function context.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/notes/queries.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/notes/queries.ts src/lib/notes/queries.test.ts
git commit -m "feat(notes): add duration bucket, recently-edited, and unread filters"
```

---

### Task 10: Extend the search route for the new filters

**Files:**
- Modify: `src/app/api/notes/search/route.ts`
- Test: `src/app/api/notes/search/route.test.ts`

**Interfaces:**
- Consumes: `listNotes` with `subjectId`/`durationBucket`/`recentlyEdited`/`unreadOnly` (Task 9).
- Produces: `GET /api/notes/search?subject=<id>&duration=short|medium|long&edited=1&unread=1`. Consumed by Task 12 (gallery fetch).

- [ ] **Step 1: Write the failing tests**

Add to `src/app/api/notes/search/route.test.ts`:

```ts
  it("passes subject, duration, edited, and unread params through", async () => {
    const request = new Request(
      "http://localhost/api/notes/search?subject=subject-1&duration=short&edited=1&unread=1",
    );

    await GET(request);

    expect(listNotesMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        subjectId: "subject-1",
        durationBucket: "short",
        recentlyEdited: true,
        unreadOnly: true,
      }),
    );
  });

  it("omits the new filters when their params are absent", async () => {
    const request = new Request("http://localhost/api/notes/search?q=cells");

    await GET(request);

    expect(listNotesMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        subjectId: null,
        durationBucket: null,
        recentlyEdited: false,
        unreadOnly: false,
      }),
    );
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/app/api/notes/search/route.test.ts`
Expected: FAIL.

- [ ] **Step 3: Extend the route handler**

In `src/app/api/notes/search/route.ts`:

```ts
import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { listNotes, type DurationBucket } from "@/lib/notes/queries";

export const dynamic = "force-dynamic";

const DURATION_BUCKETS: readonly DurationBucket[] = ["short", "medium", "long"];

/** Backs the notes filter bar (Duration, Subject, Recently edited, Unread) and full-text search box. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const url = new URL(request.url);
  const folderId = url.searchParams.get("folderId");
  const search = url.searchParams.get("q") ?? "";
  const subjectId = url.searchParams.get("subject");
  const durationParam = url.searchParams.get("duration");
  const durationBucket = DURATION_BUCKETS.includes(durationParam as DurationBucket)
    ? (durationParam as DurationBucket)
    : null;
  const recentlyEdited = url.searchParams.get("edited") === "1";
  const unreadOnly = url.searchParams.get("unread") === "1";

  try {
    const supabase = await createServerSupabaseClient();
    const notes = await listNotes(supabase, {
      folderId,
      search,
      subjectId,
      durationBucket,
      recentlyEdited,
      unreadOnly,
    });
    return Response.json({ notes });
  } catch (error) {
    console.error("Note search failed", error);
    return Response.json(
      { error: "We couldn't load your notes. Please try again." },
      { status: 500 },
    );
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/app/api/notes/search/route.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/api/notes/search/route.ts src/app/api/notes/search/route.test.ts
git commit -m "feat(api): accept subject, duration, edited, and unread filter params"
```

---

### Task 11: Mark notes opened on the note detail page

**Files:**
- Modify: `src/app/(app)/notes/[noteId]/page.tsx`
- Test: `src/app/(app)/notes/[noteId]/page.test.tsx` (create if it doesn't exist — check first)

**Interfaces:**
- Consumes: `markNoteOpened` (Task 9).
- Produces: visiting a note's detail page sets `opened_at` the first time. Leaf — nothing later depends on this.

- [ ] **Step 1: Check for an existing test file**

Run: `ls "src/app/(app)/notes/[noteId]/"` — if `page.test.tsx` exists,
read it in full and extend it in place, matching its existing mocking
style. If not, create it fresh per Step 2.

- [ ] **Step 2: Write the failing test**

If creating fresh, `src/app/(app)/notes/[noteId]/page.test.tsx`:

```tsx
import { describe, expect, it, vi } from "vitest";

const getNoteMock = vi.fn(async () => ({
  id: "note-1",
  title: "Test note",
  createdAt: "2026-08-01T00:00:00Z",
  updatedAt: "2026-08-01T00:00:00Z",
  durationSeconds: 60,
  audioUrl: null,
  folderId: null,
  blocks: [],
}));
const markNoteOpenedMock = vi.fn(async () => {});
const getCurrentUserMock = vi.fn(async () => ({ id: "user-1", email: "a@b.com" }));

vi.mock("@/lib/notes/queries", () => ({
  getNote: (...args: unknown[]) => getNoteMock(...args),
  markNoteOpened: (...args: unknown[]) => markNoteOpenedMock(...args),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({})),
  getCurrentUser: (...args: unknown[]) => getCurrentUserMock(...args),
}));
vi.mock("@/components/notes/note-editor-page", () => ({
  NoteEditorPage: () => null,
}));

import NotePage from "./page";

describe("Note detail page", () => {
  it("marks the note as opened when it loads", async () => {
    await NotePage({ params: Promise.resolve({ noteId: "note-1" }) });
    expect(markNoteOpenedMock).toHaveBeenCalledWith(expect.anything(), "note-1");
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run "src/app/(app)/notes/[noteId]/page.test.tsx"`
Expected: FAIL — `markNoteOpened` is never called.

- [ ] **Step 4: Call `markNoteOpened` in the page**

In `src/app/(app)/notes/[noteId]/page.tsx`:

```tsx
import { notFound, redirect } from "next/navigation";
import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { getNote, markNoteOpened } from "@/lib/notes/queries";
import { NoteEditorPage } from "@/components/notes/note-editor-page";

export const dynamic = "force-dynamic";

export default async function NotePage({
  params,
}: {
  params: Promise<{ noteId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  const { noteId } = await params;
  const supabase = await createServerSupabaseClient();
  const note = await getNote(supabase, noteId);

  if (!note) {
    notFound();
  }

  await markNoteOpened(supabase, noteId);

  return <NoteEditorPage note={note} />;
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run "src/app/(app)/notes/[noteId]/page.test.tsx"`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add "src/app/(app)/notes/[noteId]/page.tsx" "src/app/(app)/notes/[noteId]/page.test.tsx"
git commit -m "feat(notes): mark a note opened on first detail-page view"
```

---

### Task 12: Filter bar UI under the notes search box

**Files:**
- Modify: `src/app/(app)/notes/page.tsx`
- Modify: `src/components/notes/gallery-page.tsx`
- Modify: `src/components/notes/gallery.tsx`
- Create: `src/components/notes/filter-bar.tsx`
- Test: `src/components/notes/filter-bar.test.tsx`
- Test: `src/components/notes/gallery.test.tsx`

**Interfaces:**
- Consumes: `/api/notes/search` with the four new params (Task 10), `listSubjectLabels` (Task 8).
- Produces: `FilterBar` component; `NotesGalleryProps` gains
  `subjects: SubjectOption[]`, `filters: { subjectId, durationBucket,
  recentlyEdited, unreadOnly }`, `onFiltersChange`. URL params:
  `subject`, `duration`, `edited`, `unread`.

- [ ] **Step 1: Update the notes page to read the new search params and fetch subjects**

Replace `src/app/(app)/notes/page.tsx`:

```tsx
import { redirect } from "next/navigation";
import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import {
  listFolders,
  listNotes,
  listSubjectLabels,
  type DurationBucket,
} from "@/lib/notes/queries";
import { GalleryPage } from "@/components/notes/gallery-page";

export const dynamic = "force-dynamic";

const DURATION_BUCKETS: readonly DurationBucket[] = ["short", "medium", "long"];

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{
    subject?: string;
    duration?: string;
    edited?: string;
    unread?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  const params = await searchParams;
  const subjectId = params.subject ?? null;
  const durationBucket = DURATION_BUCKETS.includes(params.duration as DurationBucket)
    ? (params.duration as DurationBucket)
    : null;
  const recentlyEdited = params.edited === "1";
  const unreadOnly = params.unread === "1";

  const supabase = await createServerSupabaseClient();
  const [notes, folders, subjects] = await Promise.all([
    listNotes(supabase, { subjectId, durationBucket, recentlyEdited, unreadOnly }),
    listFolders(supabase),
    listSubjectLabels(supabase),
  ]);

  return (
    <GalleryPage
      initialNotes={notes}
      folders={folders}
      subjects={subjects}
      filters={{ subjectId, durationBucket, recentlyEdited, unreadOnly }}
    />
  );
}
```

- [ ] **Step 2: Thread the new props through `GalleryPage`**

In `src/components/notes/gallery-page.tsx`, read the current file (its
`onCreateFolder`/`deleteNote` bodies stay untouched), and update its
props to accept and forward `subjects` and `filters` in place of the
old `selectedTags`:

```tsx
"use client";

import type { Folder, NoteSummary, SubjectOption, DurationBucket } from "@/lib/notes/queries";
import { NotesGallery } from "./gallery";

export interface GalleryFilters {
  subjectId: string | null;
  durationBucket: DurationBucket | null;
  recentlyEdited: boolean;
  unreadOnly: boolean;
}

export function GalleryPage({
  initialNotes,
  folders,
  subjects,
  filters,
}: {
  initialNotes: NoteSummary[];
  folders: Folder[];
  subjects: SubjectOption[];
  filters: GalleryFilters;
}) {
  return (
    <NotesGallery
      initialNotes={initialNotes}
      folders={folders}
      subjects={subjects}
      filters={filters}
      onCreateFolder={async (name) => {
        // ...unchanged...
      }}
      deleteNote={async (noteId) => {
        // ...unchanged...
      }}
    />
  );
}
```

- [ ] **Step 3: Write the failing `FilterBar` test**

Create `src/components/notes/filter-bar.test.tsx`:

```tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FilterBar } from "./filter-bar";

const baseFilters = {
  subjectId: null,
  durationBucket: null,
  recentlyEdited: false,
  unreadOnly: false,
};

describe("FilterBar", () => {
  it("renders a Subject option for each subject", () => {
    render(
      <FilterBar
        subjects={[{ id: "s-1", label: "Calculus" }, { id: "s-2", label: "History" }]}
        filters={baseFilters}
        onFiltersChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("option", { name: "Calculus" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "History" })).toBeInTheDocument();
  });

  it("calls onFiltersChange with the selected subject id", async () => {
    const onFiltersChange = vi.fn();
    render(
      <FilterBar
        subjects={[{ id: "s-1", label: "Calculus" }]}
        filters={baseFilters}
        onFiltersChange={onFiltersChange}
      />,
    );
    await userEvent.selectOptions(screen.getByLabelText(/subject/i), "s-1");
    expect(onFiltersChange).toHaveBeenCalledWith({ ...baseFilters, subjectId: "s-1" });
  });

  it("calls onFiltersChange with the selected duration bucket", async () => {
    const onFiltersChange = vi.fn();
    render(
      <FilterBar subjects={[]} filters={baseFilters} onFiltersChange={onFiltersChange} />,
    );
    await userEvent.selectOptions(screen.getByLabelText(/duration/i), "short");
    expect(onFiltersChange).toHaveBeenCalledWith({ ...baseFilters, durationBucket: "short" });
  });

  it("toggles recentlyEdited when the Recently edited chip is clicked", async () => {
    const onFiltersChange = vi.fn();
    render(
      <FilterBar subjects={[]} filters={baseFilters} onFiltersChange={onFiltersChange} />,
    );
    await userEvent.click(screen.getByRole("button", { name: /recently edited/i }));
    expect(onFiltersChange).toHaveBeenCalledWith({ ...baseFilters, recentlyEdited: true });
  });

  it("toggles unreadOnly when the Unread chip is clicked", async () => {
    const onFiltersChange = vi.fn();
    render(
      <FilterBar subjects={[]} filters={baseFilters} onFiltersChange={onFiltersChange} />,
    );
    await userEvent.click(screen.getByRole("button", { name: /unread/i }));
    expect(onFiltersChange).toHaveBeenCalledWith({ ...baseFilters, unreadOnly: true });
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run src/components/notes/filter-bar.test.tsx`
Expected: FAIL — `./filter-bar` doesn't exist.

- [ ] **Step 5: Implement `FilterBar`**

Create `src/components/notes/filter-bar.tsx`:

```tsx
"use client";

import type { DurationBucket, SubjectOption } from "@/lib/notes/queries";

export interface FilterState {
  subjectId: string | null;
  durationBucket: DurationBucket | null;
  recentlyEdited: boolean;
  unreadOnly: boolean;
}

export interface FilterBarProps {
  subjects: SubjectOption[];
  filters: FilterState;
  onFiltersChange: (next: FilterState) => void;
}

const DURATION_OPTIONS: { value: DurationBucket; label: string }[] = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Medium" },
  { value: "long", label: "Long" },
];

/**
 * The notes list's filter row, relocated here from the sidebar's old tag
 * chips (see docs/superpowers/specs/2026-08-18-notes-filters-v2-design.md).
 * Lives under the search box on /notes, not in the shell.
 */
export function FilterBar({ subjects, filters, onFiltersChange }: FilterBarProps) {
  const selectClass =
    "rounded-full border border-border-default bg-white px-3 py-1.5 text-xs text-stone-700 shadow-sm transition-colors duration-200 ease-out focus:border-sage-400 focus:outline-none";
  const chipClass = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-200 ease-out ${
      active
        ? "border-sage-600 bg-sage-100 text-sage-800"
        : "border-border-default bg-white text-stone-600 hover:border-sage-300 hover:text-sage-800"
    }`;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filter notes">
      <label className="sr-only" htmlFor="filter-duration">
        Duration
      </label>
      <select
        id="filter-duration"
        className={selectClass}
        value={filters.durationBucket ?? ""}
        onChange={(e) =>
          onFiltersChange({
            ...filters,
            durationBucket: (e.target.value || null) as DurationBucket | null,
          })
        }
      >
        <option value="">Any duration</option>
        {DURATION_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <label className="sr-only" htmlFor="filter-subject">
        Subject
      </label>
      <select
        id="filter-subject"
        className={selectClass}
        value={filters.subjectId ?? ""}
        onChange={(e) => onFiltersChange({ ...filters, subjectId: e.target.value || null })}
      >
        <option value="">Any subject</option>
        {subjects.map((subject) => (
          <option key={subject.id} value={subject.id}>
            {subject.label}
          </option>
        ))}
      </select>

      <button
        type="button"
        className={chipClass(filters.recentlyEdited)}
        aria-pressed={filters.recentlyEdited}
        onClick={() => onFiltersChange({ ...filters, recentlyEdited: !filters.recentlyEdited })}
      >
        Recently edited
      </button>

      <button
        type="button"
        className={chipClass(filters.unreadOnly)}
        aria-pressed={filters.unreadOnly}
        onClick={() => onFiltersChange({ ...filters, unreadOnly: !filters.unreadOnly })}
      >
        Unread
      </button>
    </div>
  );
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run src/components/notes/filter-bar.test.tsx`
Expected: PASS.

- [ ] **Step 7: Read the existing gallery test file in full**

Read `src/components/notes/gallery.test.tsx` completely — you're
extending/rewriting parts of it, and need to match its render-helper and
mock conventions.

- [ ] **Step 8: Wire `FilterBar` and the new filter state into `gallery.tsx`**

In `src/components/notes/gallery.tsx`:

Update the imports and props:

```tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DurationBucket, Folder, NoteSummary, SubjectOption } from "@/lib/notes/queries";
import { FilterBar, type FilterState } from "./filter-bar";
import {
  IconMic,
  IconSearch,
  IconTrash,
  IconX,
} from "@/components/icons";

export interface NotesGalleryProps {
  initialNotes: NoteSummary[];
  folders: Folder[];
  subjects: SubjectOption[];
  filters: FilterState;
  /** Injectable so tests can swap the search/filter transport. */
  fetchNotes?: (params: {
    folderId: string | null;
    search: string;
    filters: FilterState;
  }) => Promise<NoteSummary[]>;
  onCreateFolder?: (name: string) => Promise<Folder>;
  deleteNote?: (noteId: string) => Promise<void>;
}
```

Update `defaultFetchNotes`:

```tsx
async function defaultFetchNotes(params: {
  folderId: string | null;
  search: string;
  filters: FilterState;
}): Promise<NoteSummary[]> {
  const query = new URLSearchParams();
  if (params.folderId) query.set("folderId", params.folderId);
  if (params.search) query.set("q", params.search);
  if (params.filters.subjectId) query.set("subject", params.filters.subjectId);
  if (params.filters.durationBucket) query.set("duration", params.filters.durationBucket);
  if (params.filters.recentlyEdited) query.set("edited", "1");
  if (params.filters.unreadOnly) query.set("unread", "1");

  const response = await fetch(`/api/notes/search?${query.toString()}`);
  if (!response.ok) throw new Error("Could not load notes.");
  const body = (await response.json()) as { notes: NoteSummary[] };
  return body.notes;
}
```

Update the `NotesGallery` function: rename `selectedTags` usage to
`filters`, add local filter state driven by the `filters` prop (mirrors
how `search` is local state seeded from nothing — filters are seeded
from the server-provided prop and changed via `FilterBar`):

```tsx
export function NotesGallery({
  initialNotes,
  folders,
  subjects,
  filters: initialFilters,
  fetchNotes = defaultFetchNotes,
  onCreateFolder,
  deleteNote,
}: NotesGalleryProps) {
  const [notes, setNotes] = useState(initialNotes);
  const [folderId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [folderList] = useState(folders);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [clearingText, setClearingText] = useState("");

  const searchInputRef = useRef<HTMLInputElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const placeholderRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  const skipInitialFetch = useRef(true);

  const runFetch = useCallback(
    (nextFolderId: string | null, nextSearch: string, nextFilters: FilterState) => {
      setIsLoading(true);
      fetchNotes({ folderId: nextFolderId, search: nextSearch, filters: nextFilters })
        .then((result) => {
          setNotes(result);
          setLoadError(false);
        })
        .catch(() => {
          setLoadError(true);
        })
        .finally(() => setIsLoading(false));
    },
    [fetchNotes],
  );

  useEffect(() => {
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      return;
    }
    const handle = setTimeout(() => {
      runFetch(folderId, search, filters);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, folderId, filters]);
```

(`runFetch`'s `selectedTags` dependency from the old code is gone since
`filters` is now passed as an explicit argument, not read from a
closure — this also removes the need for `selectedTags` in
`runFetch`'s own `useCallback` deps.)

Add the `hasFilters` computation and render `FilterBar` under the search
box, replacing `hasTags`:

```tsx
  const hasActiveFilters =
    filters.subjectId !== null ||
    filters.durationBucket !== null ||
    filters.recentlyEdited ||
    filters.unreadOnly;
```

In the JSX, right after the closing `</div>` of the search input wrapper
(the `t-clear` div) and before the `{isLoading && ...}` status
paragraph, add:

```tsx
          <FilterBar
            subjects={subjects}
            filters={filters}
            onFiltersChange={setFilters}
          />
```

Update the `EmptyState` call site and component (renaming `hasTags` to
`hasFilters`):

```tsx
            <EmptyState
              hasSearch={Boolean(search.trim())}
              hasFolder={Boolean(folderId)}
              hasFilters={hasActiveFilters}
              onClearSearch={() => setSearch("")}
            />
```

```tsx
function EmptyState({
  hasSearch,
  hasFolder,
  hasFilters,
  onClearSearch,
}: {
  hasSearch: boolean;
  hasFolder: boolean;
  hasFilters: boolean;
  onClearSearch: () => void;
}) {
  const staggerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = staggerRef.current;
    if (!el) return;
    el.classList.remove("is-shown");
    void el.offsetHeight;
    el.classList.add("is-shown");
  }, [hasSearch, hasFilters, hasFolder]);

  if (hasSearch) {
    return (
      <div ref={staggerRef} className="t-stagger mt-16 text-center">
        <p className="t-stagger-line t-stagger-line--1 font-serif text-xl italic text-stone-400">
          No notes match that search.
        </p>
        <p className="t-stagger-line t-stagger-line--2 mt-2 text-sm text-stone-500">
          Try a different word, or clear your filters.
        </p>
        <button
          type="button"
          onClick={onClearSearch}
          className="mt-4 rounded-full border border-stone-300 px-4 py-1.5 text-xs font-medium text-stone-700 transition-colors duration-200 ease-out hover:border-sage-400 hover:text-sage-800 active:scale-[0.98]"
        >
          Clear search
        </button>
      </div>
    );
  }

  if (hasFilters) {
    return (
      <div ref={staggerRef} className="t-stagger mt-16 text-center">
        <p className="t-stagger-line t-stagger-line--1 font-serif text-xl italic text-stone-400">
          No notes match the selected filters.
        </p>
      </div>
    );
  }

  if (hasFolder) {
    return (
      <div ref={staggerRef} className="t-stagger mt-16 text-center">
        <p className="t-stagger-line t-stagger-line--1 font-serif text-xl italic text-stone-400">
          Nothing in this folder yet.
        </p>
      </div>
    );
  }

  return (
    <div ref={staggerRef} className="t-stagger mt-16 text-center">
      <p className="t-stagger-line t-stagger-line--1 font-serif text-2xl italic text-stone-400">
        No notes yet — hit record.
      </p>
      <a
        href="/record"
        className="mt-4 inline-block rounded-full bg-sage-700 px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(28,25,23,0.08)] transition-all duration-200 ease-out hover:bg-sage-800 active:scale-[0.98]"
      >
        Record your first note
      </a>
    </div>
  );
}
```

- [ ] **Step 9: Write the failing gallery tests**

Add to `src/components/notes/gallery.test.tsx`, and update every
existing `render(<NotesGallery ... />)` call in the file to pass
`subjects={[]}` and `filters={{ subjectId: null, durationBucket: null, recentlyEdited: false, unreadOnly: false }}` instead of the old `selectedTags={[]}`:

```tsx
  it("sends the active filters on the debounced fetch", async () => {
    const fetchNotes = vi.fn().mockResolvedValue([]);
    render(
      <NotesGallery
        initialNotes={[]}
        folders={[]}
        subjects={[{ id: "s-1", label: "Calculus" }]}
        filters={{ subjectId: null, durationBucket: null, recentlyEdited: false, unreadOnly: false }}
        fetchNotes={fetchNotes}
      />,
    );

    await userEvent.selectOptions(screen.getByLabelText(/subject/i), "s-1");
    await waitFor(() =>
      expect(fetchNotes).toHaveBeenCalledWith(
        expect.objectContaining({ filters: expect.objectContaining({ subjectId: "s-1" }) }),
      ),
    );
  });

  it("shows a filter-specific empty state when a filter matches nothing", () => {
    render(
      <NotesGallery
        initialNotes={[]}
        folders={[]}
        subjects={[]}
        filters={{ subjectId: "s-1", durationBucket: null, recentlyEdited: false, unreadOnly: false }}
      />,
    );
    expect(
      screen.getByText(/no notes match the selected filters/i),
    ).toBeInTheDocument();
  });
```

- [ ] **Step 10: Run tests to verify they pass**

Run: `npx vitest run src/components/notes/gallery.test.tsx src/components/notes/filter-bar.test.tsx`
Expected: PASS.

- [ ] **Step 11: Run the full test suite**

Run: `npm run test`
Expected: PASS. Fix any other file constructing `<NotesGallery>` or
`<GalleryPage>` without the now-required `subjects`/`filters` props.

- [ ] **Step 12: Run lint**

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 13: Commit**

```bash
git add "src/app/(app)/notes/page.tsx" src/components/notes/gallery-page.tsx src/components/notes/gallery.tsx src/components/notes/filter-bar.tsx src/components/notes/filter-bar.test.tsx src/components/notes/gallery.test.tsx
git commit -m "feat(notes): add Duration/Subject/Recently-edited/Unread filter bar under search"
```

---

### Task 13: Manual end-to-end verification

**Files:** none (verification only).

- [ ] **Step 1: Start the dev server**

Run: `npm run dev` (confirm it binds to port 3100 per `.env.local`'s
`NEXT_PUBLIC_SITE_URL`; pass `-p 3100` explicitly only if the script
doesn't already default there).

- [ ] **Step 2: Verify tags are gone from the UI**

Visit `http://localhost:3100/notes`. Confirm: no tag chips in the
sidebar (sidebar shows only logo/New note/collapse/settings/account),
no tags shown on note cards, no tags shown on the note detail page.

- [ ] **Step 3: Verify the filter bar renders under the search box**

Confirm a row with a Duration dropdown, a Subject dropdown, a "Recently
edited" chip, and an "Unread" chip appears directly under the search
input on `/notes` — not in the sidebar.

- [ ] **Step 4: Verify Duration filtering**

If you have notes with a range of durations, select "Short" and confirm
the list narrows to your shortest-duration notes; repeat for
Medium/Long. With very few notes, terciles may produce lopsided or
empty buckets — that's expected math, not a bug, given so few data
points.

- [ ] **Step 5: Verify Subject filtering and classification**

Record a new note via `/record` with a distinct topic transcript,
finish it, and confirm it gets a subject (check the Subject dropdown
now lists one). Record a second note on the same topic and confirm it
reuses the same subject rather than creating a near-duplicate.

- [ ] **Step 6: Verify Recently edited**

Edit an existing note's title, then toggle "Recently edited" — confirm
that note appears; toggle off — confirm the full list returns.

- [ ] **Step 7: Verify Unread**

Toggle "Unread" — confirm it shows only notes never opened. Open one of
those notes, return to `/notes`, toggle "Unread" again — confirm that
note has dropped out of the unread list.

- [ ] **Step 8: Verify filters combine with search**

With a filter active, type into the search box — confirm results narrow
further (search AND the active filters).

- [ ] **Step 9: Verify the URL reflects filter state**

Confirm selecting a subject/duration or toggling a chip updates the URL
(`?subject=...`, `?duration=...`, `?edited=1`, `?unread=1`) and that
reloading the page with those params preserves the selection (server-side
`(app)/notes/page.tsx` reads them into `initialNotes`).

- [ ] **Step 10: Confirm no regressions in search, cards, and delete**

Confirm the gallery's search box, note cards (title, snippet, date,
waveform), and delete flow all still work exactly as before this plan.
