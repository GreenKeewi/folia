import type { SupabaseClient } from "@supabase/supabase-js";
import type { NoteRow, UserRow, WaitlistRow } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// D1 / D7 return-to-record rate
// ---------------------------------------------------------------------------

export interface ReturnRateResult {
  /** Users who have recorded at least 1 note. */
  activatedUsers: number;
  /** Of activated users, how many recorded a 2nd note within 1 day of their 1st. */
  d1Returned: number;
  /** Of activated users, how many recorded a 2nd note within 7 days of their 1st. */
  d7Returned: number;
  /** d1Returned / activatedUsers, 0 when there are no activated users. */
  d1Rate: number;
  /** d7Returned / activatedUsers, 0 when there are no activated users. */
  d7Rate: number;
}

/**
 * % of activated users (recorded >=1 note) who recorded a 2nd note within 1
 * day / 7 days of their first note. A user with only one note ever never
 * counts as "returned" regardless of how much time has passed.
 */
export function computeReturnRate(notes: NoteRow[]): ReturnRateResult {
  const byUser = groupByUser(notes);

  let activatedUsers = 0;
  let d1Returned = 0;
  let d7Returned = 0;

  for (const timestamps of byUser.values()) {
    activatedUsers += 1;
    if (timestamps.length < 2) continue;

    const [first, second] = timestamps; // sorted ascending
    const deltaMs = second - first;

    if (deltaMs <= DAY_MS) d1Returned += 1;
    if (deltaMs <= 7 * DAY_MS) d7Returned += 1;
  }

  return {
    activatedUsers,
    d1Returned,
    d7Returned,
    d1Rate: activatedUsers === 0 ? 0 : d1Returned / activatedUsers,
    d7Rate: activatedUsers === 0 ? 0 : d7Returned / activatedUsers,
  };
}

// ---------------------------------------------------------------------------
// Notes per active user per week
// ---------------------------------------------------------------------------

export interface WeeklyNotesPerActiveUser {
  /** ISO date (UTC) of the Monday that starts this week. */
  weekStart: string;
  activeUsers: number;
  totalNotes: number;
  /** totalNotes / activeUsers for this week, 0 when there were no active users. */
  notesPerActiveUser: number;
}

/**
 * Buckets notes into UTC, Monday-starting weeks and reports the depth of
 * usage (notes per user who was active that week) for each week that has at
 * least one note. Weeks are returned sorted ascending by weekStart.
 */
export function computeNotesPerActiveUserPerWeek(
  notes: NoteRow[],
): WeeklyNotesPerActiveUser[] {
  const weeks = new Map<string, { totalNotes: number; users: Set<string> }>();

  for (const note of notes) {
    const weekStart = weekStartIso(new Date(note.createdAt));
    const bucket = weeks.get(weekStart) ?? { totalNotes: 0, users: new Set<string>() };
    bucket.totalNotes += 1;
    bucket.users.add(note.userId);
    weeks.set(weekStart, bucket);
  }

  return Array.from(weeks.entries())
    .map(([weekStart, { totalNotes, users }]) => ({
      weekStart,
      activeUsers: users.size,
      totalNotes,
      notesPerActiveUser: users.size === 0 ? 0 : totalNotes / users.size,
    }))
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}

/** Returns the ISO (UTC) date of the Monday starting the week containing `date`. */
function weekStartIso(date: Date): string {
  const utcMidnight = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  const dayOfWeek = new Date(utcMidnight).getUTCDay(); // 0 = Sunday .. 6 = Saturday
  const daysSinceMonday = (dayOfWeek + 6) % 7; // Monday -> 0, Sunday -> 6
  const monday = new Date(utcMidnight - daysSinceMonday * DAY_MS);
  return monday.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Time-to-first-recording (secondary / friction metric)
// ---------------------------------------------------------------------------

export interface TimeToFirstRecording {
  email: string;
  invitedAt: string;
  firstRecordingAt: string;
  hoursToFirstRecording: number;
}

export interface TimeToFirstRecordingResult {
  perUser: TimeToFirstRecording[];
  /** Median hours from invite to first recording, across users with both a valid invite and a first note. 0 when there is no data. */
  medianHours: number;
  /** Mean hours, same population. 0 when there is no data. */
  meanHours: number;
}

/**
 * Time from a user's invite (`waitlist.invited_at`) to their first
 * `notes.created_at`. Joins `waitlist` to `notes` via `auth.users`: we match
 * `waitlist.email` to `auth.users.email` (case-insensitively — Postgres
 * treats emails as case-sensitive text, but signup and invite flows should
 * not), then match `auth.users.id` to `notes.user_id`. Users with no
 * matching waitlist row (e.g. seeded directly, or a manual account) are
 * skipped, since there is no invite instant to measure from — same for
 * waitlist rows with no `invited_at` yet, or users with no notes yet.
 */
export function computeTimeToFirstRecording(
  notes: NoteRow[],
  waitlist: WaitlistRow[],
  users: UserRow[],
): TimeToFirstRecordingResult {
  const firstNoteByUser = new Map<string, number>();
  for (const note of notes) {
    const ts = new Date(note.createdAt).getTime();
    const existing = firstNoteByUser.get(note.userId);
    if (existing === undefined || ts < existing) {
      firstNoteByUser.set(note.userId, ts);
    }
  }

  const emailToUserId = new Map<string, string>();
  for (const user of users) {
    if (user.email) emailToUserId.set(user.email.toLowerCase(), user.id);
  }

  const perUser: TimeToFirstRecording[] = [];

  for (const entry of waitlist) {
    if (!entry.invitedAt) continue;
    const userId = emailToUserId.get(entry.email.toLowerCase());
    if (!userId) continue;
    const firstNoteMs = firstNoteByUser.get(userId);
    if (firstNoteMs === undefined) continue;

    const invitedMs = new Date(entry.invitedAt).getTime();
    const hours = (firstNoteMs - invitedMs) / (60 * 60 * 1000);

    perUser.push({
      email: entry.email,
      invitedAt: entry.invitedAt,
      firstRecordingAt: new Date(firstNoteMs).toISOString(),
      hoursToFirstRecording: hours,
    });
  }

  const hoursList = perUser.map((p) => p.hoursToFirstRecording).sort((a, b) => a - b);

  return {
    perUser,
    medianHours: median(hoursList),
    meanHours: mean(hoursList),
  };
}

// ---------------------------------------------------------------------------
// Vanity metrics (explicitly NOT success criteria — see product doc §7)
// ---------------------------------------------------------------------------

export interface VanityMetrics {
  /** Total waitlist signups. Vanity metric — do not treat as a success criterion. */
  waitlistSignups: number;
  /** Total notes ever created, across all users. Vanity metric — do not treat as a success criterion. */
  totalNotes: number;
}

export function computeVanityMetrics(
  waitlist: WaitlistRow[],
  notes: NoteRow[],
): VanityMetrics {
  return {
    waitlistSignups: waitlist.length,
    totalNotes: notes.length,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function groupByUser(notes: NoteRow[]): Map<string, number[]> {
  const byUser = new Map<string, number[]>();
  for (const note of notes) {
    const ts = new Date(note.createdAt).getTime();
    const list = byUser.get(note.userId) ?? [];
    list.push(ts);
    byUser.set(note.userId, list);
  }
  for (const list of byUser.values()) list.sort((a, b) => a - b);
  return byUser;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function median(sortedValues: number[]): number {
  if (sortedValues.length === 0) return 0;
  const mid = Math.floor(sortedValues.length / 2);
  return sortedValues.length % 2 === 0
    ? (sortedValues[mid - 1] + sortedValues[mid]) / 2
    : sortedValues[mid];
}

// ---------------------------------------------------------------------------
// Fetch + compute: the read side other code (the dashboard page) calls.
// ---------------------------------------------------------------------------

export interface RetentionMetrics {
  returnRate: ReturnRateResult;
  weeklyNotesPerActiveUser: WeeklyNotesPerActiveUser[];
  timeToFirstRecording: TimeToFirstRecordingResult;
  vanity: VanityMetrics;
}

/**
 * Fetches the raw rows this module needs and computes all four retention
 * metrics. Requires a service-role client: `auth.users` is read via the
 * Supabase Admin API (not exposed over PostgREST), and RLS on `notes` /
 * `waitlist` would otherwise scope results to a single user.
 */
export async function getRetentionMetrics(
  supabase: SupabaseClient,
): Promise<RetentionMetrics> {
  const [notes, waitlist, users] = await Promise.all([
    fetchAllNotes(supabase),
    fetchAllWaitlist(supabase),
    fetchAllUsers(supabase),
  ]);

  return {
    returnRate: computeReturnRate(notes),
    weeklyNotesPerActiveUser: computeNotesPerActiveUserPerWeek(notes),
    timeToFirstRecording: computeTimeToFirstRecording(notes, waitlist, users),
    vanity: computeVanityMetrics(waitlist, notes),
  };
}

// Hard ceilings on how much this dashboard will ever pull into memory in one
// request. This computes everything in-process on every page load (no
// caching, no materialized views), so unbounded queries are a real
// resource-exhaustion risk as the table grows — even with the page now
// admin-gated. At MVP scale these caps won't be hit; if they ever are, that's
// the signal to move this to a scheduled rollup/materialized view instead of
// raising the numbers.
const MAX_ROWS_PER_TABLE = 50_000;
const MAX_USER_PAGES = 50; // 50 * 1000 = 50,000 users, matches MAX_ROWS_PER_TABLE

async function fetchAllNotes(supabase: SupabaseClient): Promise<NoteRow[]> {
  const { data, error } = await supabase
    .from("notes")
    .select("user_id, created_at")
    .order("created_at", { ascending: true })
    .limit(MAX_ROWS_PER_TABLE);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    userId: row.user_id as string,
    createdAt: row.created_at as string,
  }));
}

async function fetchAllWaitlist(supabase: SupabaseClient): Promise<WaitlistRow[]> {
  const { data, error } = await supabase
    .from("waitlist")
    .select("email, invited_at")
    .order("created_at", { ascending: true })
    .limit(MAX_ROWS_PER_TABLE);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    email: row.email as string,
    invitedAt: (row.invited_at as string | null) ?? null,
  }));
}

/**
 * Paginates through the Admin API's listUsers to cover every user, not just
 * the first page — bounded by MAX_USER_PAGES so a misbehaving API response
 * (or a very large user base) can't turn this into an unbounded loop.
 */
async function fetchAllUsers(supabase: SupabaseClient): Promise<UserRow[]> {
  const users: UserRow[] = [];
  let page = 1;
  const perPage = 1000;

  while (page <= MAX_USER_PAGES) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) throw error;

    for (const user of data.users) {
      users.push({ id: user.id, email: user.email ?? null });
    }

    if (data.users.length < perPage) break;
    page += 1;
  }

  return users;
}
