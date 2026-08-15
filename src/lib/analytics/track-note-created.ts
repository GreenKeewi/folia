/**
 * Note-creation tracking hook.
 *
 * Design decision: Folia does NOT maintain a separate `note_creation_events`
 * table. Every metric in the product doc (§7) — D1/D7 return-to-record rate,
 * notes per active user per week, time-to-first-recording, and the raw
 * "note created" event / note-count-per-user data — is fully derivable from
 * `public.notes.created_at` (one row already exists per note, written exactly
 * once at creation time). A parallel events table would duplicate that same
 * (user_id, created_at) pair with no extra information, for zero analytical
 * benefit, at the cost of another table to keep consistent. See
 * `src/lib/analytics/metrics.ts` for the read side.
 *
 * This function exists anyway, as the single named call site the product doc
 * asks for, so the save-flow code has one obvious line to add
 * (`trackNoteCreated(...)`) without needing to know the underlying storage
 * decision. Today it's a documented no-op. If a future requirement needs
 * data that doesn't live on `notes` (e.g. a client platform, or an event
 * that isn't 1:1 with a note), swap the no-op body for a real insert without
 * changing this function's signature or call sites.
 */
export function trackNoteCreated(
  userId: string,
  noteId: string,
  createdAt: string | Date,
): void {
  if (!userId || !noteId) {
    throw new Error("trackNoteCreated requires a userId and a noteId");
  }
  // Intentional no-op — see module doc comment above. The metrics in
  // metrics.ts read `notes.created_at` directly, so no write is needed here.
  void createdAt;
}
