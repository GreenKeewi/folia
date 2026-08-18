-- Storage bucket for uploaded recording audio, backing `notes.audio_url`.
-- Private: recordings can contain sensitive speech. `notes.audio_url`
-- stores the object's storage PATH only; playback URLs are signed
-- per note view with a short expiry (src/lib/audio/signed-url.ts), so no
-- long-lived credential is ever persisted (see PR #10 review).
insert into storage.buckets (id, name, public)
values ('note-audio', 'note-audio', false)
on conflict (id) do nothing;

-- Objects are stored under `${auth.uid()}/<uuid>.<ext>`; policies key off
-- that leading path segment so a user can only touch their own recordings.
create policy "note_audio_insert_own" on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'note-audio'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "note_audio_select_own" on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'note-audio'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "note_audio_delete_own" on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'note-audio'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
