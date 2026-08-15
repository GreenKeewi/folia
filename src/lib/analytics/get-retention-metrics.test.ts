import { describe, expect, it } from "vitest";
import { getRetentionMetrics } from "./metrics";

/**
 * Minimal fake Supabase client covering the surface `getRetentionMetrics`
 * touches: `.from("notes"|"waitlist").select(...)` and
 * `.auth.admin.listUsers(...)`.
 */
function fakeSupabase({
  notes,
  waitlist,
  users,
}: {
  notes: { user_id: string; created_at: string }[];
  waitlist: { email: string; invited_at: string | null }[];
  users: { id: string; email: string | null }[];
}) {
  return {
    from(table: string) {
      const result = async () => {
        if (table === "notes") return { data: notes, error: null };
        if (table === "waitlist") return { data: waitlist, error: null };
        throw new Error(`unexpected table ${table}`);
      };
      return {
        select: () => ({
          order: () => ({
            limit: result,
          }),
        }),
      };
    },
    auth: {
      admin: {
        listUsers: async ({ page }: { page: number; perPage: number }) => {
          if (page > 1) return { data: { users: [] }, error: null };
          return { data: { users }, error: null };
        },
      },
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
}

describe("getRetentionMetrics", () => {
  it("returns zeroed-out metrics for an empty database", async () => {
    const supabase = fakeSupabase({ notes: [], waitlist: [], users: [] });
    const metrics = await getRetentionMetrics(supabase);

    expect(metrics.returnRate.activatedUsers).toBe(0);
    expect(metrics.weeklyNotesPerActiveUser).toEqual([]);
    expect(metrics.timeToFirstRecording.perUser).toEqual([]);
    expect(metrics.vanity).toEqual({ waitlistSignups: 0, totalNotes: 0 });
  });

  it("wires notes, waitlist, and users together end to end", async () => {
    const supabase = fakeSupabase({
      notes: [
        { user_id: "u1", created_at: "2026-01-02T00:00:00Z" },
        { user_id: "u1", created_at: "2026-01-02T06:00:00Z" },
      ],
      waitlist: [{ email: "alice@example.com", invited_at: "2026-01-01T00:00:00Z" }],
      users: [{ id: "u1", email: "alice@example.com" }],
    });

    const metrics = await getRetentionMetrics(supabase);

    expect(metrics.returnRate.activatedUsers).toBe(1);
    expect(metrics.returnRate.d1Returned).toBe(1);
    expect(metrics.timeToFirstRecording.perUser).toHaveLength(1);
    expect(metrics.timeToFirstRecording.perUser[0].hoursToFirstRecording).toBeCloseTo(24);
    expect(metrics.vanity).toEqual({ waitlistSignups: 1, totalNotes: 2 });
  });
});
