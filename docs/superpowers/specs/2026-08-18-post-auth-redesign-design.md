# Post-Auth Redesign — Design Spec

Date: 2026-08-18
Status: Approved for phased implementation

## Context

Everything past signup/login (notes list, note detail, recording) is being
redesigned for a cleaner, more "enterprise" feel: a real sidebar shell,
tag-based filtering instead of folders, note archival with auto-delete,
a redesigned recording experience (movable dock, more reactive waveform),
and AI-assisted note formatting. This spec covers the full scope, broken
into five phases that ship and are reviewed independently.

## Global decisions (apply across all phases)

- **No shadcn/ui dependency.** Components are hand-rolled Tailwind, but
  built with a composable, variant-driven API (props for
  size/intent/etc.) so they *could* be swapped onto shadcn primitives
  later without a rewrite.
- **Icons:** add `hugeicons-react` (or equivalent) as a dependency, but
  only use it in *new* UI (sidebar, settings, chips, dock, archive
  controls). The existing hand-authored `src/components/icons.tsx` set
  stays as-is everywhere it's already used — no wholesale icon swap.
- **Folders:** removed from all UI (sidebar, mobile select, gallery).
  The `folders` table, `folder_id` column on `notes`, and
  `/api/folders` route are left in the database/codebase untouched —
  this is a UI-only removal, data stays for a possible future
  folder→tag migration.
- **Color/accent system:** all accent, focus, and interactive colors
  draw from the existing `sage` Tailwind scale — no new accent hue is
  introduced. Primary buttons everywhere adopt the "Join the waitlist"
  landing-page treatment:
  `bg-gradient-to-b from-sage-600 to-sage-800`, inset top highlight +
  soft sage drop shadow, `hover:from-sage-700 hover:to-sage-900`,
  `active:scale-[0.98]`, `focus-visible:outline-sage-700`.
- **Borders:** audit and darken border utilities that currently read as
  too faint (`border-stone-*`/`border-sage-*` at low weight) for better
  contrast against the canvas background. This is a contrast fix, not a
  new border system.
- **Theme:** light mode only. No dark mode work in this project.
- **Background & sectioning:** a smooth, subtly grainy sage-green
  gradient behind the whole app shell. Every discrete UI region
  (sidebar, main panel, cards, dock) gets generous border-radius so it
  reads as its own floating component on top of the gradient, not a
  flat page.
- **Responsiveness:** every phase must work down to small mobile
  widths — this is stated explicitly for Phase 3 (recording controls)
  but applies everywhere.

## Phase 1 — Shell & Foundation

**Goal:** the persistent app shell every post-auth page lives inside,
plus the sitewide visual foundation (gradient background, border
contrast, button/accent system) so later phases build on solid ground.

**Sidebar** (custom, collapsible to an icon-only rail):
- Top: Folia mark + **New Note** button (primary/sage-gradient style) —
  clicking it creates a note and navigates directly into the note page
  (no `/record` detour; that route is retired in Phase 3, but the New
  Note button's target behavior is decided here).
- Search input.
- Tag/filter chip list: multi-select chips, each optionally expandable
  into a dropdown for sub-filters (e.g. date range). This list replaces
  the folders UI entirely. (Chip *interaction* is fully wired up in
  Phase 2 alongside the notes list; Phase 1 delivers the chip component
  and static rendering in the sidebar.)
- Bottom: **Settings** link, account avatar/menu (billing, sign out).
  Settings page itself is built in Phase 4; Phase 1 just wires the
  sidebar entry point (can route to a stub).

**Layout shell:** sidebar + main content area composed in a shared
layout (likely `src/app/(app)/layout.tsx` wrapping the post-auth
routes), sitting on the new gradient background.

**Explicitly out of scope for Phase 1:** notes list/filtering logic,
archive functionality, recording UX changes, AI formatting. The
existing `/notes` and `/record` pages are restyled to sit inside the
new shell but their internal logic is untouched until Phases 2–3.

**Files likely touched:** new `src/components/shell/` (sidebar,
collapse toggle, layout wrapper), a new post-auth route group layout,
`globals.css` (gradient background, darkened border tokens, button
utility if not componentized), `package.json` (hugeicons dependency),
`src/components/notes/gallery.tsx` (remove folder sidebar/mobile-select
blocks — UI only, keep data-layer folder code untouched).

## Phase 2 — Notes List & Filtering

**Goal:** rebuild `/notes` as a single unified, filterable list — "one
big filter" per the product goal — replacing the folder-scoped gallery.

- Tag chips in the sidebar (built in Phase 1) become live filters:
  multi-select, AND/OR behavior TBD at implementation time based on
  what feels right with real tag data.
- "Archived" appears as a chip/filter among the others (per user
  decision — no separate Archive page).
- Enterprise-feeling list/card treatment: clear hierarchy, consistent
  spacing, good empty states for zero-results and zero-notes.
- Search (wired into the Phase 1 sidebar search input) filters the same
  list.

**Files likely touched:** `src/components/notes/gallery.tsx` (or its
replacement), `src/lib/notes/queries.ts`, `src/app/api/notes/search/route.ts`
(extend for tag + archived filtering), `src/app/notes/page.tsx`.

## Phase 3 — Note Creation & Recording UX

**Goal:** collapse note creation and recording into one flow, and
redesign the recording controls.

- Retire the standalone `/record` route. New Note (Phase 1) navigates
  straight into a note page that supports recording inline.
- Recording controls (mic button + waveform) become a **movable dock**:
  draggable anywhere within the note canvas, not fixed to the bottom.
- Waveform animation is more reactive/sensitive to input level than
  today's.
- Record button and dock are slightly smaller than current sizing.
- Must be fully usable/responsive on mobile, tablet, and desktop —
  drag behavior needs a sane touch equivalent (or a fallback fixed
  position on small screens if dragging isn't practical there).

**Files likely touched:** `src/components/record/` (largely
restructured), `src/components/record/use-recording-session.ts`,
`src/app/record/` (removed once merged into note page),
`src/app/notes/[noteId]/page.tsx` (gains inline recording).

## Phase 4 — Archive & Settings

**Goal:** archival with scheduled auto-delete, and a real Settings
page.

- Settings page (reachable from sidebar): auto-delete window for
  archived notes — preset dropdown: **Never / 7 days / 30 days / 90
  days**. Also houses account/billing controls.
- Per-note archive action (from the notes list and/or note detail).
- DB: add an `archived_at` (nullable timestamp) column to `notes`
  (migration required — no archive column exists today).
- Scheduled cleanup: a job (Supabase cron or equivalent) that
  hard-deletes notes archived longer than the user's configured window.
- Archived notes are excluded from default list views but reachable via
  the "Archived" filter chip (Phase 2).

**Files likely touched:** new migration
(`supabase/migrations/*_notes_archive.sql`), `src/app/settings/`
(new), `src/app/api/notes/[noteId]/route.ts` (archive action), a new
scheduled function/cron migration for cleanup.

## Phase 5 — AI Formatting

**Goal:** a cheap/fast AI call that formats a note's content when
recording finalizes, plus a reference page showing every block type.

- Define the formatting block set (heading, bullet list, numbered list,
  action items/checklist, quote, key-facts table, callout, etc.) —
  finalized collaboratively before wiring into the real pipeline.
- Build a standalone reference page (e.g. `/internal/formatting-blocks`
  or similar, not user-facing) rendering a live-styled example of each
  block so the set can be reviewed visually.
- Wire a cheap model call (via AI Gateway / provider TBD at
  implementation time) into the note finalization flow
  (`/api/notes/finalize`) to convert raw transcript into these blocks.
- This phase is the most independent of the five and could be
  reordered earlier if desired — noted as an option, not committed to.

**Files likely touched:** new reference page, `src/app/api/notes/finalize/route.ts`,
prompt/formatting logic (new module under `src/lib/notes/` or similar).

## Cross-cutting risks / open items to resolve during implementation

- Chip filter semantics (AND vs OR across multiple selected tags) —
  decide with real data during Phase 2.
- Drag-to-move dock on touch devices — may need a simplified mobile
  fallback (Phase 3).
- Archive auto-delete cron mechanism (Supabase pg_cron vs external
  scheduler) — confirm what's available in this Supabase project during
  Phase 4.
- AI provider/model choice for formatting — confirm via Vercel AI
  Gateway during Phase 5 rather than hardcoding a provider SDK.
