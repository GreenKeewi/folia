# Phase 2: Notes List & Filtering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire real tag data end-to-end — sidebar chips become live,
server-backed filters on `/notes`, replacing the folder-scoped fetch that
Phase 1 left in place but hid from the UI. Search stays wired the way it
already is (the gallery's own search box); tags become the second, new
filter axis.

**Architecture:** Tags already exist in the DB (`public.tags`, one row per
`(note_id, label)`, no separate label-catalog table — see
`supabase/migrations/20260814000400_create_tags.sql`). No migration is
needed this phase. `listNotes` gains a `tagLabels` filter (OR/union
semantics — a note matches if it has *any* selected tag; decided here per
the spec's "TBD, decide with real data" note, because freeform per-note
tags make AND nearly always yield zero results once a user picks two
tags). A new `listTagLabels` query returns the distinct tag vocabulary for
the sidebar's chip list. Selected-tag state moves from `AppShell`'s local
`useState` (Phase 1, disconnected from the notes fetch) to the URL's
`tags` search param, because `(app)/layout.tsx` (owns `AppShell`) and
`(app)/notes/page.tsx` (owns the notes fetch) are siblings in the render
tree with no shared React state — the URL is the only channel they both
read. Clicking a chip always navigates to `/notes` (via `router.push`) so
the effect of a filter selection is visible regardless of which page you
clicked it from.

**Not in this phase:** the "Archived" filter chip (spec calls it out as
belonging among the tag chips, but `notes.archived_at` doesn't exist until
Phase 4 — wiring an Archived chip now would filter to a permanently-empty
result). The sidebar's `TagChip` dropdown sub-filter (date range) — no
dropdown content is defined yet; chips render as plain toggles. Folder
data-layer code (`listFolders`, `folder_id`) — left untouched per the
spec's folder migration note; only the fetch that already ignores it
(`gallery.tsx`'s `folderId` state, always `null`) becomes fully mooted by
tag/search becoming the real filters, but folder plumbing itself is not
deleted in this phase (that's a bigger removal better done once no phase
needs to fall back to it).

**Tech Stack:** Next.js 16 (App Router, `searchParams` as a `Promise`),
React 19, Tailwind v4, Vitest + Testing Library + user-event, Supabase
(PostgREST via `@supabase/supabase-js`).

**Spec:** `docs/superpowers/specs/2026-08-18-post-auth-redesign-design.md`
(Global decisions + Phase 2 section)

## Global Constraints

- No shadcn/ui dependency; components stay hand-rolled but variant/props-driven.
- All accent/interactive color comes from the existing `sage` Tailwind scale — no new hue.
- Light mode only, no dark mode work.
- Folders: UI-only removal already done in Phase 1. Do not touch `folders` table, `folder_id` column, or `/api/folders`. Do not delete folder data-layer code this phase.
- Dev server runs on **port 3100** in this worktree (`.env.local` sets `NEXT_PUBLIC_SITE_URL=http://localhost:3100`) — use that URL for manual verification, not the Next.js default 3000.
- Every query in `src/lib/notes/queries.ts` runs through the user-scoped client; RLS enforces ownership. Never add an explicit `user_id` filter — follow the existing pattern (see the file's top-of-file comment).

---

### Task 1: `listTagLabels` and tag filtering in `listNotes`

**Files:**
- Modify: `src/lib/notes/queries.ts`
- Test: `src/lib/notes/queries.test.ts`

**Interfaces:**
- Consumes: nothing new (extends existing `SupabaseClient`-based queries).
- Produces:
  ```ts
  export interface ListNotesOptions {
    folderId?: string | null;
    search?: string | null;
    tagLabels?: string[] | null;
  }
  export async function listNotes(
    supabase: SupabaseClient,
    options?: ListNotesOptions,
  ): Promise<NoteSummary[]>;

  export async function listTagLabels(
    supabase: SupabaseClient,
  ): Promise<string[]>;
  ```
  `listTagLabels` consumed by Task 3 (`(app)/layout.tsx`). `listNotes`'s
  new `tagLabels` option consumed by Task 2 (search route) and Task 5
  (notes page).

- [ ] **Step 1: Write the failing tests**

Add to `src/lib/notes/queries.test.ts`, inside the existing `describe("listNotes", ...)` block (after the `"filters by folder when one is selected"` test):

```ts
  it("filters to notes carrying any of the selected tags", async () => {
    const notes = builder(ok([{ note_id: "note-1" }, { note_id: "note-2" }]));
    const blocks = builder(ok([]));

    await listNotes(client({ notes, note_blocks: blocks, tags: notes }), {
      tagLabels: ["biology", "chemistry"],
    });

    expect(callsTo(notes, "in")).toContainEqual([
      "label",
      ["biology", "chemistry"],
    ]);
  });

  it("returns nothing, without listing notes, when no note carries the selected tags", async () => {
    const notes = builder(ok([]));
    const blocks = builder(ok([]));

    await expect(
      listNotes(client({ notes, note_blocks: blocks, tags: notes }), {
        tagLabels: ["nonexistent"],
      }),
    ).resolves.toEqual([]);
  });

  it("combines tag and search filters as an intersection", async () => {
    // tags query first, then title search, then transcript search, then notes list.
    const notes = builder(
      ok([{ note_id: "note-1" }]),
      ok([{ id: "note-1" }]),
      ok([summaryRow]),
    );
    const blocks = builder(ok([{ note_id: "note-9" }]), ok([summaryBlock]));

    await listNotes(client({ notes, note_blocks: blocks, tags: notes }), {
      tagLabels: ["biology"],
      search: "chlorophyll",
    });

    // Final notes-list query filters by the search∪ ids AND is further
    // scoped with `.in("id", tagMatchingIds)`.
    expect(callsTo(notes, "in")).toEqual([
      ["label", ["biology"]],
      ["id", ["note-1", "note-9"]],
      ["id", ["note-1"]],
    ]);
  });
```

Add a new top-level `describe` block for `listTagLabels` at the end of the file (after the `deleteNote` block):

```ts
describe("listTagLabels", () => {
  it("returns the deduplicated, alphabetically sorted tag vocabulary", async () => {
    const tags = builder(
      ok([{ label: "biology" }, { label: "chemistry" }, { label: "biology" }]),
    );

    await expect(listTagLabels(client({ tags }))).resolves.toEqual([
      "biology",
      "chemistry",
    ]);
  });

  it("surfaces a query failure", async () => {
    const tags = builder({ data: null, error: { message: "boom" } });

    await expect(listTagLabels(client({ tags }))).rejects.toThrow("boom");
  });
});
```

Update the test file's import line to include `listTagLabels`:

```ts
import {
  createFolder,
  deleteNote,
  getNote,
  listFolders,
  listNotes,
  listTagLabels,
  updateNoteBlockContent,
} from "./queries";
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/notes/queries.test.ts`
Expected: FAIL — `listTagLabels is not a function` / tag-filter assertions fail (no `tagLabels` handling yet).

- [ ] **Step 3: Implement `tagNoteIds`, `listTagLabels`, and the `tagLabels` filter**

In `src/lib/notes/queries.ts`, update `ListNotesOptions`:

```ts
export interface ListNotesOptions {
  folderId?: string | null;
  search?: string | null;
  tagLabels?: string[] | null;
}
```

Update `listNotes`'s signature destructure and add the tag-id lookup before building the notes query (insert right after the existing `search`-driven `matchingIds` block, before `let query = supabase.from("notes")...`):

```ts
export async function listNotes(
  supabase: SupabaseClient,
  { folderId, search, tagLabels }: ListNotesOptions = {},
): Promise<NoteSummary[]> {
  const term = toTsQuery(search ?? "");

  let matchingIds: string[] | null = null;
  if (term) {
    matchingIds = await searchNoteIds(supabase, term);
    if (matchingIds.length === 0) return [];
  }

  let tagMatchingIds: string[] | null = null;
  if (tagLabels && tagLabels.length > 0) {
    tagMatchingIds = await tagNoteIds(supabase, tagLabels);
    if (tagMatchingIds.length === 0) return [];
  }

  let query = supabase
    .from("notes")
    .select("id, title, created_at, duration_seconds, folder_id, tags(label)")
    .order("created_at", { ascending: false });

  if (folderId) query = query.eq("folder_id", folderId);
  if (matchingIds) query = query.in("id", matchingIds);
  if (tagMatchingIds) query = query.in("id", tagMatchingIds);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  // ...rest of the function is unchanged from here.
```

Add `tagNoteIds` as a new helper near `searchNoteIds` (same file, after `searchNoteIds`'s closing brace):

```ts
/**
 * Resolves which notes carry any of the given tag labels — OR/union
 * semantics. Freeform per-note tags (no shared catalog) make AND nearly
 * always empty once a user selects two chips, so union is the filter a
 * multi-select chip list should apply here.
 */
async function tagNoteIds(
  supabase: SupabaseClient,
  labels: string[],
): Promise<string[]> {
  const { data, error } = await supabase
    .from("tags")
    .select("note_id")
    .in("label", labels);

  if (error) throw new Error(error.message);

  const ids = new Set<string>();
  for (const row of (data ?? []) as { note_id: string }[]) ids.add(row.note_id);
  return [...ids];
}
```

Add `listTagLabels` as a new exported function, placed near `listFolders` (after its closing brace):

```ts
/**
 * The sidebar's chip vocabulary: every distinct tag label across the
 * user's notes. There's no separate tag-catalog table (see
 * 20260814000400_create_tags.sql) — labels live only on `tags` rows — so
 * this dedupes in the app layer rather than a SQL DISTINCT, since
 * PostgREST doesn't expose one directly through the client.
 */
export async function listTagLabels(supabase: SupabaseClient): Promise<string[]> {
  const { data, error } = await supabase.from("tags").select("label");
  if (error) throw new Error(error.message);

  const labels = new Set<string>();
  for (const row of (data ?? []) as { label: string }[]) labels.add(row.label);
  return [...labels].sort((a, b) => a.localeCompare(b));
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/notes/queries.test.ts`
Expected: PASS (all tests, including the 5 new ones)

- [ ] **Step 5: Commit**

```bash
git add src/lib/notes/queries.ts src/lib/notes/queries.test.ts
git commit -m "feat(notes): add tag filtering and tag vocabulary queries"
```

---

### Task 2: Extend `/api/notes/search` for tag filtering

**Files:**
- Modify: `src/app/api/notes/search/route.ts`
- Test: `src/app/api/notes/search/route.test.ts` (create if it doesn't exist; check first)

**Interfaces:**
- Consumes: `listNotes` with `tagLabels` (Task 1).
- Produces: `GET /api/notes/search?tag=biology&tag=chemistry&q=...` — repeated `tag` params, each one tag label. Consumed by Task 5's `defaultFetchNotes` in `gallery.tsx`.

- [ ] **Step 1: Check for an existing test file**

Run: `ls src/app/api/notes/search/` — if `route.test.ts` exists, read it in full before editing (extend it in place, matching its existing mocking style, rather than replacing it). If it doesn't exist, create it fresh per Step 2 below.

- [ ] **Step 2: Write the failing test**

If no test file exists, create `src/app/api/notes/search/route.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";

const listNotesMock = vi.fn(async () => []);
const getCurrentUserMock = vi.fn(async () => ({ id: "user-1", email: "a@b.com" }));

vi.mock("@/lib/notes/queries", () => ({
  listNotes: (...args: unknown[]) => listNotesMock(...args),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({})),
  getCurrentUser: (...args: unknown[]) => getCurrentUserMock(...args),
}));

import { GET } from "./route";

describe("GET /api/notes/search", () => {
  it("passes repeated tag params through as tagLabels", async () => {
    const request = new Request(
      "http://localhost/api/notes/search?tag=biology&tag=chemistry&q=cells",
    );

    await GET(request);

    expect(listNotesMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        tagLabels: ["biology", "chemistry"],
        search: "cells",
      }),
    );
  });

  it("passes an empty tagLabels array when no tag params are present", async () => {
    const request = new Request("http://localhost/api/notes/search?q=cells");

    await GET(request);

    expect(listNotesMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ tagLabels: [] }),
    );
  });

  it("returns 401 when signed out", async () => {
    getCurrentUserMock.mockResolvedValueOnce(null as never);
    const request = new Request("http://localhost/api/notes/search");

    const response = await GET(request);

    expect(response.status).toBe(401);
  });
});
```

If a test file already exists, add these three `it` blocks into its existing `describe`, adapting to whatever mock style it already uses (do not introduce a second, conflicting `vi.mock` for the same module).

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/app/api/notes/search/route.test.ts`
Expected: FAIL — `tagLabels` not passed to `listNotes`.

- [ ] **Step 4: Extend the route handler**

Replace the body of `src/app/api/notes/search/route.ts` from the `const url = ...` line through the `try` block's `listNotes` call:

```ts
import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { listNotes } from "@/lib/notes/queries";

export const dynamic = "force-dynamic";

/** Backs the gallery's tag chip filters and full-text search box. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const url = new URL(request.url);
  const folderId = url.searchParams.get("folderId");
  const search = url.searchParams.get("q") ?? "";
  const tagLabels = url.searchParams.getAll("tag");

  try {
    const supabase = await createServerSupabaseClient();
    const notes = await listNotes(supabase, { folderId, search, tagLabels });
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

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/app/api/notes/search/route.test.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/app/api/notes/search/route.ts src/app/api/notes/search/route.test.ts
git commit -m "feat(api): accept repeated tag params in notes search route"
```

---

### Task 3: Fetch real tag data into the sidebar

**Files:**
- Modify: `src/app/(app)/layout.tsx`
- Test: `src/app/(app)/layout.test.tsx` (extend the existing one from Phase 1 — read it first)

**Interfaces:**
- Consumes: `listTagLabels` (Task 1), existing `AppShell` (unchanged props this task).
- Produces: `AppShell` receives real `{ id: string; label: string }[]` tag data instead of Phase 1's hardcoded `[]`. `id` and `label` are the same string (labels have no separate id — see Task 1's doc comment on `listTagLabels`).

- [ ] **Step 1: Read the existing layout test**

Read `src/app/(app)/layout.test.tsx` in full — it currently mocks `getCurrentUser` only. You'll add a mock for `listTagLabels` alongside it.

- [ ] **Step 2: Write the failing test**

Add this test to the existing `describe("(app) layout", ...)` block, and add the new mock at the top of the file alongside the existing `vi.mock("@/lib/supabase/server", ...)`:

```ts
vi.mock("@/lib/notes/queries", () => ({
  listTagLabels: vi.fn(async () => ["biology", "chemistry"]),
}));
vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: vi.fn(async () => ({ email: "a@b.com" })),
  createServerSupabaseClient: vi.fn(async () => ({})),
}));
```

(If `createServerSupabaseClient` is not already mocked in the file, add it — the layout will now call it to build the client `listTagLabels` needs.)

```ts
  it("passes real tag labels through to the sidebar's chip list", async () => {
    const ui = await AppLayout({ children: <p>Inner page</p> });
    render(ui);
    expect(screen.getByRole("button", { name: "biology" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "chemistry" })).toBeInTheDocument();
  });
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run "src/app/(app)/layout.test.tsx"`
Expected: FAIL — no chips named "biology"/"chemistry" rendered (layout still passes `tags={[]}` via `AppShell`'s internal default).

- [ ] **Step 4: Wire the fetch into the layout**

Replace `src/app/(app)/layout.tsx`:

```tsx
// src/app/(app)/layout.tsx
import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { listTagLabels } from "@/lib/notes/queries";
import { AppShell } from "@/components/shell/app-shell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const supabase = await createServerSupabaseClient();
  const labels = await listTagLabels(supabase);
  const tags = labels.map((label) => ({ id: label, label }));

  return (
    <AppShell userEmail={user?.email ?? ""} tags={tags}>
      {children}
    </AppShell>
  );
}
```

This requires `AppShell` to accept a `tags` prop (currently hardcoded internally to `[]` — see `src/components/shell/app-shell.tsx:20`). Update `AppShellProps` and the `Sidebar` call:

```tsx
// src/components/shell/app-shell.tsx changes:
export interface AppShellProps {
  userEmail: string;
  tags: { id: string; label: string }[];
  children: React.ReactNode;
}

export function AppShell({ userEmail, tags, children }: AppShellProps) {
  // ...unchanged collapsed/selectedTagIds state...

  return (
    // ...unchanged wrapper...
        <Sidebar
          tags={tags}
          selectedTagIds={selectedTagIds}
          // ...rest unchanged...
```

(Only the `tags={[]}` literal on the `<Sidebar>` call becomes `tags={tags}`, and the prop is threaded through from `AppShellProps`. `AppShell`'s own test file, `src/components/shell/app-shell.test.tsx`, passes no `tags` prop today — update its two `render(<AppShell userEmail="a@b.com">...)` calls to `render(<AppShell userEmail="a@b.com" tags={[]}>...)` so they keep compiling; the assertions themselves are unaffected since both existing tests don't check chip content.)

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run "src/app/(app)/layout.test.tsx" src/components/shell/app-shell.test.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/app/\(app\)/layout.tsx src/app/\(app\)/layout.test.tsx src/components/shell/app-shell.tsx src/components/shell/app-shell.test.tsx
git commit -m "feat(shell): fetch real tag vocabulary into the sidebar"
```

---

### Task 4: Lift selected-tag state to the URL

**Files:**
- Modify: `src/components/shell/app-shell.tsx`
- Test: `src/components/shell/app-shell.test.tsx`

**Interfaces:**
- Consumes: `useRouter`, `usePathname`, `useSearchParams` from `next/navigation`.
- Produces: clicking a tag chip in `AppShell` reads/writes the `tags` URL search param (comma-separated labels) and navigates to `/notes` with that param set. Consumed by Task 5 (`(app)/notes/page.tsx` reads `tags` from `searchParams`).

- [ ] **Step 1: Write the failing tests**

Replace `src/components/shell/app-shell.test.tsx` in full:

```tsx
// src/components/shell/app-shell.test.tsx
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppShell } from "./app-shell";

const pushMock = vi.fn();
let searchParamsValue = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/notes",
  useSearchParams: () => searchParamsValue,
}));

describe("AppShell", () => {
  beforeEach(() => {
    pushMock.mockClear();
    searchParamsValue = new URLSearchParams();
  });

  it("renders the sidebar and the page content", () => {
    render(
      <AppShell userEmail="a@b.com" tags={[]}>
        <p>Page content</p>
      </AppShell>,
    );
    expect(screen.getByRole("link", { name: /new note/i })).toBeInTheDocument();
    expect(screen.getByText("Page content")).toBeInTheDocument();
  });

  it("applies the grain-gradient background wrapper", () => {
    const { container } = render(
      <AppShell userEmail="a@b.com" tags={[]}>
        <p>Page content</p>
      </AppShell>,
    );
    expect(container.querySelector(".folia-grain-bg")).not.toBeNull();
  });

  it("marks a chip selected when its label is present in the tags URL param", () => {
    searchParamsValue = new URLSearchParams("tags=biology");
    render(
      <AppShell userEmail="a@b.com" tags={[{ id: "biology", label: "biology" }]}>
        <p>Page content</p>
      </AppShell>,
    );
    expect(screen.getByRole("button", { name: "biology" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("navigates to /notes with the tag added to the URL when an unselected chip is clicked", async () => {
    render(
      <AppShell userEmail="a@b.com" tags={[{ id: "biology", label: "biology" }]}>
        <p>Page content</p>
      </AppShell>,
    );
    await userEvent.click(screen.getByRole("button", { name: "biology" }));
    expect(pushMock).toHaveBeenCalledWith("/notes?tags=biology");
  });

  it("navigates with the tag removed from the URL when a selected chip is clicked again", async () => {
    searchParamsValue = new URLSearchParams("tags=biology%2Cchemistry");
    render(
      <AppShell
        userEmail="a@b.com"
        tags={[
          { id: "biology", label: "biology" },
          { id: "chemistry", label: "chemistry" },
        ]}
      >
        <p>Page content</p>
      </AppShell>,
    );
    await userEvent.click(screen.getByRole("button", { name: "biology" }));
    expect(pushMock).toHaveBeenCalledWith("/notes?tags=chemistry");
  });

  it("drops the tags param entirely when the last selected tag is removed", async () => {
    searchParamsValue = new URLSearchParams("tags=biology");
    render(
      <AppShell userEmail="a@b.com" tags={[{ id: "biology", label: "biology" }]}>
        <p>Page content</p>
      </AppShell>,
    );
    await userEvent.click(screen.getByRole("button", { name: "biology" }));
    expect(pushMock).toHaveBeenCalledWith("/notes");
  });
});
```

- [ ] **Step 2: Run tests to verify the new ones fail**

Run: `npx vitest run src/components/shell/app-shell.test.tsx`
Expected: FAIL on the four new tag-URL tests — `AppShell` still uses local `useState` for `selectedTagIds`, ignoring the URL entirely.

- [ ] **Step 3: Rewrite `AppShell` to derive selection from the URL**

Replace `src/components/shell/app-shell.tsx`:

```tsx
// src/components/shell/app-shell.tsx
"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Sidebar } from "./sidebar";

export interface AppShellProps {
  userEmail: string;
  tags: { id: string; label: string }[];
  children: React.ReactNode;
}

export function AppShell({ userEmail, tags, children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const selectedTagIds = (searchParams.get("tags") ?? "")
    .split(",")
    .filter(Boolean);

  const handleToggleTag = (tagId: string) => {
    const next = selectedTagIds.includes(tagId)
      ? selectedTagIds.filter((id) => id !== tagId)
      : [...selectedTagIds, tagId];

    const params = new URLSearchParams(searchParams.toString());
    if (next.length > 0) {
      params.set("tags", next.join(","));
    } else {
      params.delete("tags");
    }

    const query = params.toString();
    router.push(query ? `/notes?${query}` : "/notes");
  };

  return (
    <div className="folia-grain-bg h-dvh w-full overflow-hidden">
      <div className="mx-auto flex h-full w-full max-w-[1400px] gap-4 p-4">
        <Sidebar
          tags={tags}
          selectedTagIds={selectedTagIds}
          onToggleTag={handleToggleTag}
          userEmail={userEmail}
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((v) => !v)}
        />
        <main
          key={pathname}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto rounded-[var(--radius-shell)] border border-border-default bg-canvas-raised/60 p-6 shadow-sm"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
```

Note: `key={pathname}` on `<main>` is unrelated to tag filtering — it's a
pre-existing-pattern safeguard so React remounts page content (resetting
any local scroll/animation state) on route changes; add it only if
`src/components/shell/app-shell.tsx` doesn't already have some form of
remount-on-navigate behavior. If the current file (read in Task 3) has no
such thing, omit `key={pathname}` and the `usePathname` import/call
entirely — it's not required by any test in this task and would be dead
code. (Check before adding; don't introduce unused complexity.)

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/shell/app-shell.test.tsx`
Expected: PASS (7 tests)

- [ ] **Step 5: Run the full suite to catch fallout in components that render `AppShell`**

Run: `npm run test`
Expected: PASS. `useSearchParams` requires the component tree calling it
to be inside a `<Suspense>` boundary when rendered by the real Next.js App
Router (not an issue in the Vitest unit tests above, which render
`AppShell` directly) — check `src/app/(app)/layout.tsx` renders `AppShell`
directly as a Client Component boundary already established by Task 3;
if `npm run build` (Step 7 below) reports a missing-Suspense error, wrap
the `<AppShell>` call in `(app)/layout.tsx` with `<Suspense
fallback={null}>`.

- [ ] **Step 6: Commit**

```bash
git add src/components/shell/app-shell.tsx src/components/shell/app-shell.test.tsx
git commit -m "feat(shell): drive tag chip selection from the URL search params"
```

- [ ] **Step 7: Build check for the Suspense boundary**

Run: `npm run build`
Expected: succeeds. If it fails specifically citing `useSearchParams`
needing a Suspense boundary, apply the fix noted in Step 5, then re-run
`npm run build` to confirm, then amend this task's commit is not
required — make a follow-up commit instead:

```bash
git add src/app/\(app\)/layout.tsx
git commit -m "fix(shell): wrap AppShell in Suspense for useSearchParams"
```

---

### Task 5: Wire tag + search filtering into the notes page and gallery

**Files:**
- Modify: `src/app/(app)/notes/page.tsx`
- Modify: `src/components/notes/gallery-page.tsx`
- Modify: `src/components/notes/gallery.tsx`
- Test: `src/components/notes/gallery.test.tsx` (read in full first, extend in place)

**Interfaces:**
- Consumes: `listNotes` with `tagLabels` (Task 1), `/api/notes/search?tag=...` (Task 2).
- Produces: `NotesGalleryProps` gains `selectedTags: string[]` (the tag
  labels active from the URL at page-load time). `defaultFetchNotes`
  sends them as repeated `tag` params. No new exports consumed by later
  phases — this is the leaf of the chain.

- [ ] **Step 1: Update the notes page to read the `tags` search param**

Replace `src/app/(app)/notes/page.tsx`:

```tsx
import { redirect } from "next/navigation";
import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { listFolders, listNotes } from "@/lib/notes/queries";
import { GalleryPage } from "@/components/notes/gallery-page";

// Branches on the session and reads user-scoped data, so it must never be
// prerendered.
export const dynamic = "force-dynamic";

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{ tags?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  const { tags } = await searchParams;
  const selectedTags = tags ? tags.split(",").filter(Boolean) : [];

  const supabase = await createServerSupabaseClient();
  const [notes, folders] = await Promise.all([
    listNotes(supabase, { tagLabels: selectedTags }),
    listFolders(supabase),
  ]);

  return (
    <GalleryPage
      initialNotes={notes}
      folders={folders}
      selectedTags={selectedTags}
    />
  );
}
```

- [ ] **Step 2: Thread `selectedTags` through `GalleryPage`**

In `src/components/notes/gallery-page.tsx`, add the prop and pass it through:

```tsx
"use client";

import type { Folder, NoteSummary } from "@/lib/notes/queries";
import { NotesGallery } from "./gallery";

export function GalleryPage({
  initialNotes,
  folders,
  selectedTags,
}: {
  initialNotes: NoteSummary[];
  folders: Folder[];
  selectedTags: string[];
}) {
  return (
    <NotesGallery
      initialNotes={initialNotes}
      folders={folders}
      selectedTags={selectedTags}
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

(Only the `selectedTags` prop is new — the `onCreateFolder`/`deleteNote` bodies are untouched from the current file.)

- [ ] **Step 3: Read the existing gallery test file in full**

Read `src/components/notes/gallery.test.tsx` completely before editing —
it's not reproduced here since you're extending it, and you need to match
its existing render-helper/mock conventions exactly.

- [ ] **Step 4: Write the failing tests**

Add these `it` blocks to the existing `describe` for `NotesGallery` (or
the top-level describe if there's no nested one — match whatever the file
already uses), and update every existing `render(<NotesGallery ... />)`
call in the file to include `selectedTags={[]}` (a required prop from
this task on) so pre-existing tests keep compiling:

```tsx
  it("sends selected tags as repeated tag params on the initial debounced fetch", async () => {
    const fetchNotes = vi.fn().mockResolvedValue([]);
    render(
      <NotesGallery
        initialNotes={[]}
        folders={[]}
        selectedTags={["biology"]}
        fetchNotes={fetchNotes}
      />,
    );

    // Selection changes (not just mount) trigger a fetch — search text
    // changing is the existing trigger; assert the tag is included when
    // the debounced fetch fires.
    const search = screen.getByLabelText(/search/i);
    await userEvent.type(search, "x");
    await waitFor(() =>
      expect(fetchNotes).toHaveBeenCalledWith(
        expect.objectContaining({ tags: ["biology"] }),
      ),
    );
  });

  it("shows a tag-specific empty state when a tag filter matches nothing", () => {
    render(
      <NotesGallery
        initialNotes={[]}
        folders={[]}
        selectedTags={["nonexistent-tag"]}
      />,
    );
    expect(
      screen.getByText(/no notes match the selected tags/i),
    ).toBeInTheDocument();
  });
```

Check the top of the test file for how `waitFor` and `userEvent` are
imported (`@testing-library/react` and `@testing-library/user-event`
respectively) — add those imports if not already present.

- [ ] **Step 5: Run tests to verify the new ones fail**

Run: `npx vitest run src/components/notes/gallery.test.tsx`
Expected: FAIL — `selectedTags` prop doesn't exist yet, tag params aren't sent, no tag-specific empty state.

- [ ] **Step 6: Wire `selectedTags` through `gallery.tsx`**

In `src/components/notes/gallery.tsx`:

Update `NotesGalleryProps` and `defaultFetchNotes`:

```tsx
export interface NotesGalleryProps {
  initialNotes: NoteSummary[];
  folders: Folder[];
  selectedTags: string[];
  /** Injectable so tests can swap the search/filter transport. */
  fetchNotes?: (params: {
    folderId: string | null;
    search: string;
    tags: string[];
  }) => Promise<NoteSummary[]>;
  onCreateFolder?: (name: string) => Promise<Folder>;
  /** Deletes a note server-side; resolves once the note is gone. */
  deleteNote?: (noteId: string) => Promise<void>;
}
```

```tsx
async function defaultFetchNotes(params: {
  folderId: string | null;
  search: string;
  tags: string[];
}): Promise<NoteSummary[]> {
  const query = new URLSearchParams();
  if (params.folderId) query.set("folderId", params.folderId);
  if (params.search) query.set("q", params.search);
  for (const tag of params.tags) query.append("tag", tag);

  const response = await fetch(`/api/notes/search?${query.toString()}`);
  if (!response.ok) throw new Error("Could not load notes.");
  const body = (await response.json()) as { notes: NoteSummary[] };
  return body.notes;
}
```

Update the `NotesGallery` function signature and its fetch wiring:

```tsx
export function NotesGallery({
  initialNotes,
  folders,
  selectedTags,
  fetchNotes = defaultFetchNotes,
  onCreateFolder,
  deleteNote,
}: NotesGalleryProps) {
  const [notes, setNotes] = useState(initialNotes);
  const [folderId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [folderList] = useState(folders);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);

  const skipInitialFetch = useRef(true);

  const runFetch = useCallback(
    (nextFolderId: string | null, nextSearch: string) => {
      setIsLoading(true);
      fetchNotes({ folderId: nextFolderId, search: nextSearch, tags: selectedTags })
        .then((result) => {
          setNotes(result);
          setLoadError(false);
        })
        .catch(() => {
          setLoadError(true);
        })
        .finally(() => setIsLoading(false));
    },
    [fetchNotes, selectedTags],
  );

  useEffect(() => {
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      return;
    }
    const handle = setTimeout(() => {
      runFetch(folderId, search);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, folderId, selectedTags]);
```

(`selectedTags` added to the effect's dependency array so a chip toggle —
which changes the URL, causing `(app)/notes/page.tsx` to re-render with
new `initialNotes` *and* remount `GalleryPage`/`NotesGallery` with a new
`selectedTags` prop — also re-triggers the debounced fetch path for
subsequent search-box edits. Since the component remounts on navigation
with fresh `initialNotes` already matching the new tag filter from the
server, this dependency mainly matters for keeping `runFetch`'s closure
correct if the component instance is preserved across a client
transition.)

Update the `EmptyState` call site and the component itself:

```tsx
            <EmptyState
              hasSearch={Boolean(search.trim())}
              hasFolder={Boolean(folderId)}
              hasTags={selectedTags.length > 0}
              onClearSearch={() => setSearch("")}
            />
```

```tsx
function EmptyState({
  hasSearch,
  hasFolder,
  hasTags,
  onClearSearch,
}: {
  hasSearch: boolean;
  hasFolder: boolean;
  hasTags: boolean;
  onClearSearch: () => void;
}) {
  if (hasSearch) {
    return (
      <div className="folia-pop mt-16 text-center">
        <p className="font-serif text-xl italic text-stone-400">
          No notes match that search.
        </p>
        <p className="mt-2 text-sm text-stone-500">
          Try a different word, or check another folder.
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

  if (hasTags) {
    return (
      <div className="folia-pop mt-16 text-center">
        <p className="font-serif text-xl italic text-stone-400">
          No notes match the selected tags.
        </p>
      </div>
    );
  }

  if (hasFolder) {
    return (
      <div className="folia-pop mt-16 text-center">
        <p className="font-serif text-xl italic text-stone-400">
          Nothing in this folder yet.
        </p>
      </div>
    );
  }

  return (
    <div className="folia-pop mt-16 text-center">
      <p className="font-serif text-2xl italic text-stone-400">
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

- [ ] **Step 7: Run tests to verify they pass**

Run: `npx vitest run src/components/notes/gallery.test.tsx src/app/api/notes/search/route.test.ts`
Expected: PASS

- [ ] **Step 8: Run the full test suite**

Run: `npm run test`
Expected: PASS. Fix any other test file that constructs `<NotesGallery>` or `<GalleryPage>` without the now-required `selectedTags` prop.

- [ ] **Step 9: Run lint**

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 10: Commit**

```bash
git add src/app/\(app\)/notes/page.tsx src/components/notes/gallery-page.tsx src/components/notes/gallery.tsx src/components/notes/gallery.test.tsx
git commit -m "feat(notes): wire tag chip filtering into the notes list"
```

---

### Task 6: Apply transitions.dev motion to the new filtering UI

**Files:**
- Modify: `src/app/globals.css` (install `_root.css` motion tokens if not already present, plus the two chosen transitions' `:root` blocks)
- Modify: `src/components/shell/tag-chip.tsx`
- Modify: `src/components/notes/gallery.tsx` (search clear button, empty state)

**Interfaces:** none new — CSS/class wiring only, no prop/type changes.

Per the user's explicit request for this phase, apply the
`transitions-dev` skill's catalog (base path
`C:\Users\User\.claude\skills\transitions-dev`) to the UI this phase
touches, replacing ad-hoc `transition-colors duration-200` utility
classes on the filtering surfaces with the library's tuned snippets
where a clear match exists. Read
`C:\Users\User\.claude\skills\transitions-dev\SKILL.md`'s Decision
rules and Output format sections in full before starting.

- [ ] **Step 1: Install the motion-token root block**

Check whether `src/app/globals.css` already imports or contains the
`_root.css` motion-token `:root` block (look for `--duration-quick` or
similar token names). If absent, read
`C:\Users\User\.claude\skills\transitions-dev\_root.css` in full and
paste its contents into `src/app/globals.css`, inside/adjacent to the
existing `@theme`/`:root` rules (Tailwind v4's `@theme` block and a
plain `:root` block can coexist in the same file — add a plain `:root {
... }` block if one doesn't already exist, do not put custom-property
motion tokens meant as plain CSS variables inside `@theme` unless they
need to become Tailwind utilities, which these don't).

- [ ] **Step 2: Apply "Avatar group hover" motion to `TagChip`**

Read `C:\Users\User\.claude\skills\transitions-dev\11-avatar-group-hover.md`
in full. The sidebar's tag chip list (`role="group"
aria-label="Filter by tag"` in `src/components/shell/sidebar.tsx`) is
exactly the "horizontal stack of chips/pills" case the decision rules
name for this transition. Apply it to the `<div role="group">` wrapper
in `sidebar.tsx` and the individual `TagChip` buttons in `tag-chip.tsx`:
paste the reference file's CSS verbatim into `globals.css` (its own
`:root` var block plus the `.t-avatar`/hover-lift rules, renamed/scoped
to the chip markup per the file's own class names — do not invent new
class names, use the ones the reference file documents), wire the
documented hooks onto the chip button elements, and add the JS
orchestration snippet (pointer distance-falloff) as a small module
under `src/components/shell/` if the reference requires JS (check the
file — if it's a pure-CSS `:hover` approach for a static list, skip the
JS step; if it needs per-item distance calculation via JS, add
`src/components/shell/tag-chip-hover.ts` exporting a single
`attachAvatarGroupHover(container: HTMLElement): () => void` function
that wires pointermove/pointerleave and returns a cleanup, called from
a `useEffect` in `sidebar.tsx` on the group container's ref). Preserve
the `prefers-reduced-motion` guard from the reference file verbatim.

- [ ] **Step 3: Apply "Input clear with dissolve" to the gallery search box**

Read
`C:\Users\User\.claude\skills\transitions-dev\13-input-clear-dissolve.md`
in full. `src/components/notes/gallery.tsx`'s search `<input
id="notes-search">` and its clear (`✕`) button
(`aria-label="Clear search"`) match this transition's trigger exactly.
Paste the reference's CSS verbatim into `globals.css`, wire the
documented `.t-clear`/`is-clearing`/`has-value` hooks onto the input
wrapper and clear button in `gallery.tsx`, and add the JS orchestration
(per-word streak dissolve) inline in `gallery.tsx`'s existing clear
handler (`onClick={() => setSearch("")}`) — wrap the state clear so the
dissolve animation plays before/alongside the value reset, following
the reference file's orchestration snippet exactly (adapt selectors
only, keep timing reads from CSS custom properties via
`getComputedStyle`).

- [ ] **Step 4: Apply "Texts reveal" to the gallery empty states**

Read `C:\Users\User\.claude\skills\transitions-dev\18-texts-reveal.md`
in full. The `EmptyState` component in `gallery.tsx` (headline +
supporting line, matches the reference's named use case "empty state")
currently uses a plain `folia-pop` custom animation class. Replace it
with the texts-reveal snippet: paste the CSS verbatim, wire the
`.t-stagger`-family hooks onto the headline/supporting-line pair in
each of `EmptyState`'s three branches (search-empty, tags-empty,
folder-empty, zero-notes — added/renamed in Task 5), keep
`prefers-reduced-motion` handling. If `folia-pop` is used elsewhere in
the codebase beyond `EmptyState`, leave it defined and only change the
usages inside `EmptyState`; if `EmptyState` is its only consumer,
remove the now-dead `folia-pop` rule from `globals.css` in this same
step (verify with `grep -rn "folia-pop" src` first — don't guess).

- [ ] **Step 5: Verify with the existing test suite**

Run: `npm run test`
Expected: PASS. These are class-name/CSS additions on existing
elements — if any test asserts on a specific className that this task
replaced (e.g. asserting `folia-pop` is present), update that
assertion to match the new class name rather than reverting the CSS
change.

- [ ] **Step 6: Run lint**

Run: `npm run lint`
Expected: no errors.

- [ ] **Step 7: Manually verify motion in the browser**

With `npm run dev` running on port 3100, visit `/notes`. Confirm:
tag chips lift with a distance-falloff hover effect and settle with a
bouncy return; clearing the search box dissolves the text instead of
just vanishing it; an empty-state message (trigger it via a
no-match search or tag filter) staggers in rather than popping. Confirm
no motion plays when the OS "reduce motion" setting is on (toggle it in
your OS accessibility settings, or use browser dev tools' "Emulate CSS
prefers-reduced-motion: reduce").

- [ ] **Step 8: Commit**

```bash
git add src/app/globals.css src/components/shell/tag-chip.tsx src/components/shell/sidebar.tsx src/components/notes/gallery.tsx
git commit -m "feat(motion): apply transitions.dev chip hover, input clear, and text reveal"
```

---

### Task 7: Manual end-to-end verification

**Files:** none (verification only).

- [ ] **Step 1: Start the dev server on the correct port**

Run: `npm run dev -- -p 3100` (or confirm `.env.local`'s
`NEXT_PUBLIC_SITE_URL=http://localhost:3100` is matched by however `npm
run dev` is already configured to bind in this worktree — check
`package.json`'s `dev` script and `next.config.*` first; only pass `-p
3100` explicitly if the script doesn't already default there).

- [ ] **Step 2: Verify tag chips are real and clickable**

Visit `http://localhost:3100/notes`. Confirm the sidebar's chip list
shows real tag labels from your notes (not empty, not placeholder text).
If you have no notes with tags yet, create one via `/record` with a
transcript that would produce at least one tag through the existing
finalize pipeline, or add a row directly to `public.tags` for a test
note.

- [ ] **Step 3: Verify single-tag filtering**

Click one tag chip. Confirm: the URL updates to `/notes?tags=<label>`,
the chip shows as selected (filled sage background), and the note list
narrows to only notes carrying that tag.

- [ ] **Step 4: Verify multi-tag (OR) filtering**

Click a second tag chip while the first is still selected. Confirm the
URL becomes `/notes?tags=<label1>,<label2>` and the list shows the union
— notes with *either* tag, not just notes with both.

- [ ] **Step 5: Verify deselecting**

Click the first selected chip again. Confirm it un-selects, the URL drops
that label (keeping the other), and the list updates accordingly. Click
the last remaining selected chip; confirm the `tags` param disappears
from the URL entirely (bare `/notes`).

- [ ] **Step 6: Verify search still works alongside tag filtering**

With a tag selected, type into the gallery's search box. Confirm results
narrow further (search AND the selected tag) and the debounce (250ms)
still feels responsive, not janky.

- [ ] **Step 7: Verify the zero-results empty state**

Select a tag combination (or a single tag) with no matching notes.
Confirm the "No notes match the selected tags." empty state renders
instead of a blank list or the zero-notes-at-all message.

- [ ] **Step 8: Verify chip click from a non-notes page routes correctly**

Navigate to `/record`, then click a tag chip in the sidebar. Confirm it
navigates to `/notes?tags=<label>` and the filtered list renders there.

- [ ] **Step 9: Confirm no regressions in existing folder/search UI**

Confirm the gallery's search box, note cards, and delete flow all still
work exactly as before this phase (Phase 2 didn't touch delete or card
rendering — this is a smoke check, not new functionality).

---

## Self-Review Notes (for the plan author)

- **Spec coverage:** "Tag chips in the sidebar become live filters,
  multi-select" (Task 4, 5) — resolved as OR/union semantics, documented
  in Architecture and Task 1's `tagNoteIds` comment, since the spec left
  AND-vs-OR as a during-implementation decision. "Search filters the same
  list" (already true pre-Phase-2 via the gallery's own search box; Task
  5 preserves and combines it with tag filtering). "Enterprise-feeling
  list/card treatment... good empty states for zero-results and
  zero-notes" (zero-notes state pre-existed; Task 5 adds the missing
  zero-tag-results state). `src/lib/notes/queries.ts` extension (Task 1),
  `src/app/api/notes/search/route.ts` extension (Task 2),
  `src/components/notes/gallery.tsx`/`gallery.tsx`'s replacement (Task
  5), `src/app/notes/page.tsx` (now `(app)/notes/page.tsx`, Task 5) — all
  the spec's "Files likely touched" are covered.
- **Explicitly deferred (documented in Architecture, not silently
  dropped):** the "Archived" filter chip — blocked on Phase 4's
  `archived_at` column; the `TagChip` dropdown sub-filter (date range) —
  no spec'd sub-filter content exists yet to wire up; folder data-layer
  removal — out of scope per the spec's explicit "left...untouched" note.
- **Type consistency check:** `ListNotesOptions.tagLabels` (Task 1) →
  `listNotes(supabase, { tagLabels })` calls in Task 2's route and Task
  5's page match the same field name throughout. `SidebarTag { id,
  label }` (Phase 1, unchanged) → `AppShellProps.tags: { id: string;
  label: string }[]` (Task 3) matches. `NotesGalleryProps.selectedTags:
  string[]` (Task 5) is a new prop name distinct from
  `AppShellProps.tags`/`SidebarProps.selectedTagIds` (both keyed by tag
  *label*, since `listTagLabels` treats label as the id) — verified
  consistent: the URL's `tags` param, `AppShell`'s `selectedTagIds`,
  `NotesPage`'s `selectedTags`, and `listNotes`'s `tagLabels` all carry
  the same string values (labels) end-to-end, just named per each layer's
  existing convention.
