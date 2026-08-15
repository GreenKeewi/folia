/**
 * Shared row shapes for the retention metrics calculations. These are the
 * minimal fields pulled from Supabase — kept separate from the DB client so
 * the pure calculation functions in `metrics.ts` can be unit tested with
 * plain arrays, no database required.
 */

/** A row from `public.notes`, projected down to what metrics need. */
export interface NoteRow {
  userId: string;
  createdAt: string;
}

/** A row from `public.waitlist`, projected down to what metrics need. */
export interface WaitlistRow {
  email: string;
  invitedAt: string | null;
}

/**
 * A row from `auth.users` (fetched via the Supabase Admin API, since
 * `auth.users` is not exposed over PostgREST), projected to what metrics
 * need.
 */
export interface UserRow {
  id: string;
  email: string | null;
}
