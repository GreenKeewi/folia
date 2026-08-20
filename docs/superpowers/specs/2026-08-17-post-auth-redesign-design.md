# Post-auth UX/UI redesign

Date: 2026-08-17
Status: approved pending final sign-off
Worktree: `../folia-cc-ux-changes`, branch `cc-ux-changes`

## Goal

Rebuild everything past login/signup (notes, recording, settings) into one
consistent, enterprise-feeling product: sidebar-driven navigation, a single
filterable notes surface (no folders), archival with auto-delete, an
in-note recording dock, and a cheap AI formatting pass — all animated with
one shared morph system.

## Cross-cutting decisions (apply to every phase)

- **Component base**: shadcn/ui, installed fresh (`npx shadcn@latest init`).
- **Icons**: Hugeicons free/open tier. Any icon not available for free
  falls back to Lucide (already a shadcn dependency) rather than a
  Hugeicons Pro import.
- **Animation**: Motion (Framer Motion) is the *only* animation library.
  Shared `layoutId` drives every morph: sidebar collapse/expand, note
  card → note detail, tab/filter switching, the floating record dock
  moving/docking. No competing transition system (no CSS-only page
  transitions, no View Transitions API) so motion stays visually
  consistent site-wide.
- **Visual language**: smooth grainy green gradient background (CSS
  `background` + SVG/canvas noise overlay, theme-aware light/dark),
  generous border-radius on every section so panels read as distinct
  components sitting on the gradient. Enterprise tone: restrained color,
  strong contrast (WCAG AA minimum), no playful/demo styling.
- **Responsiveness**: every new surface is designed mobile-first and
  verified at phone/tablet/desktop widths, including the draggable dock
  (falls back to a fixed bottom bar on narrow viewports where free-drag
  isn't practical).
- **AI provider**: Anthropic Claude Haiku 4.5, called directly via the
  `@anthropic-ai/sdk`, `ANTHROPIC_API_KEY` env var (added to
  `.env.example`).
- **Testing**: TDD per existing repo convention (vitest + Testing
  Library). Each phase ships with unit tests for new lib code and
  component tests for new interactive components, mirroring the
  `*.test.ts(x)` pattern already in the repo.
- **Delegation**: implementation is subagent-driven. Independent phases'
  independent tasks (e.g. schema+API vs. pure UI components within a
  phase) are dispatched to parallel subagents where they don't share
  files; sequential where they do.

## Phase 1 — Shell & navigation

Replace the current top-level layout with a persistent shadcn sidebar
(collapsible, morph-animated) covering: New Note, Notes (filtered view),
Archive, Settings, account/sign-out. Remove all folder UI/navigation.
Apply the gradient background and rounded-section shell to every
post-auth page. This phase establishes the design system (color tokens,
radius scale, motion primitives) that phases 2-5 consume — it must land
first and is the one phase with no isolated sub-agent split, since it's
inherently one cohesive layout change.

Files: new `src/components/shell/` (sidebar, app-shell, gradient
background), `src/app/(app)/layout.tsx`-style wrapper, Tailwind theme
tokens in `globals.css`.

## Phase 2 — Notes: unified filtering, archive, delete

Replace `gallery.tsx`/`gallery-page.tsx`'s folder-based grouping with one
filterable list/grid driven by tags (existing `tags` column) plus a
status filter (Active / Archived). Archive action moves a note to
Archived (soft state, still queryable); Archive tab lists archived notes
with per-note "Delete now" alongside the auto-delete countdown. `Folder`
type and `folder_id` plumbing are removed from the UI layer (schema
column can stay for now — dropping it is a migration decision the
Settings/retention phase can revisit, not required for this phase).

Migration: add `archived_at timestamptz null` and
`scheduled_delete_at timestamptz null` to `notes`.

Files: `src/components/notes/gallery.tsx` rewrite, new
`src/components/notes/note-filters.tsx`, `src/lib/notes/queries.ts`
(archive/unarchive/delete-now functions), migration file.

## Phase 3 — Recording UX

"New Note" in the sidebar creates a note row and navigates straight into
`/notes/[noteId]` in recording mode — `/record` as a distinct route is
removed. Recording controls (record button + waveform) become a floating
dock (shadcn + Motion `drag` constraints) draggable anywhere within the
note viewport, defaulting to bottom-center. Waveform reacts more
sensitively to input level (lower smoothing/threshold in the existing
analyser code) and the record button is reduced in size. Dock collapses
to a fixed, non-draggable bottom bar under a breakpoint.

Files: `src/components/record/*` merges into the note editor tree,
`src/app/notes/[noteId]/page.tsx` gains recording-mode state, new
`src/components/record/recording-dock.tsx`, tuning in `waveform.tsx`.

## Phase 4 — AI formatting

Replace `src/lib/structure`'s detector pipeline with a single Haiku 4.5
call (`src/lib/structure/format.ts`) that takes the raw transcript and
returns the same `NoteBlock[]` shape (transcript/todo/formula/diagram/
summary/chart/flashcard), reusing detector logic only where it's cheaper
than an AI call (e.g. trivial timestamp math) or as a deterministic
fallback if the AI call fails. New showcase page at
`/format-blocks` (internal/dev-facing, linked from Settings) statically
renders one example of every block type so design/product can see the
full formatting vocabulary at a glance.

Files: `src/lib/structure/format.ts` (new), existing detectors trimmed
to fallback-only, `src/app/format-blocks/page.tsx` (new, static).

## Phase 5 — Settings & retention

New `/settings` page (linked from sidebar): retention period selector
(e.g. 7/30/90 days / never) for auto-delete of archived notes, account
info, sign-out. A scheduled job (Supabase `pg_cron` or a Next.js route
hit by Vercel Cron) sweeps `notes` where `scheduled_delete_at < now()`
and hard-deletes them.

Migration: `user_settings` table (`user_id`, `archive_retention_days`);
on archive, `scheduled_delete_at` is computed from that setting.

Files: `src/app/settings/page.tsx` (new), migration, cron route or
`pg_cron` migration, `src/lib/notes/queries.ts` retention helpers.

## Out of scope

- Dropping the `folders`/`folder_id` schema entirely (UI-level removal
  only in Phase 2).
- Any billing/plan-tier gating of retention length.
- Hugeicons Pro icons.
