-- Cached generated summaries, one row per (note, mode). Detail-level modes
-- (detail/short/explainer/study_guide) are expensive-ish Haiku calls, so the
-- Summary tab must not regenerate on every tab switch — this table is the
-- cache. `content` is jsonb because study_guide carries terms+questions
-- while the prose modes carry plain text; see SummaryModeContent in
-- src/lib/structure/summary.ts. Ownership has no user_id of its own, same
-- pattern as note_blocks: every policy joins back through notes.
create table if not exists public.note_summaries (
  note_id uuid not null references public.notes (id) on delete cascade,
  mode text not null check (
    mode in ('detail', 'short', 'explainer', 'study_guide')
  ),
  content jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (note_id, mode)
);

create index if not exists note_summaries_note_id_idx on public.note_summaries (note_id);

alter table public.note_summaries enable row level security;

create policy "note_summaries_select_own" on public.note_summaries
  for select
  to authenticated
  using (
    exists (
      select 1 from public.notes
      where notes.id = note_summaries.note_id
        and notes.user_id = auth.uid()
    )
  );

create policy "note_summaries_insert_own" on public.note_summaries
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.notes
      where notes.id = note_summaries.note_id
        and notes.user_id = auth.uid()
    )
  );

create policy "note_summaries_update_own" on public.note_summaries
  for update
  to authenticated
  using (
    exists (
      select 1 from public.notes
      where notes.id = note_summaries.note_id
        and notes.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.notes
      where notes.id = note_summaries.note_id
        and notes.user_id = auth.uid()
    )
  );

create policy "note_summaries_delete_own" on public.note_summaries
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.notes
      where notes.id = note_summaries.note_id
        and notes.user_id = auth.uid()
    )
  );
