import { describe, expect, it } from "vitest";
import {
  computeNotesPerActiveUserPerWeek,
  computeReturnRate,
  computeTimeToFirstRecording,
  computeVanityMetrics,
} from "./metrics";
import type { NoteRow, UserRow, WaitlistRow } from "./types";

function note(userId: string, createdAt: string): NoteRow {
  return { userId, createdAt };
}

describe("computeReturnRate", () => {
  it("returns zeros for no users", () => {
    const result = computeReturnRate([]);
    expect(result).toEqual({
      activatedUsers: 0,
      d1Returned: 0,
      d7Returned: 0,
      d1Rate: 0,
      d7Rate: 0,
    });
  });

  it("counts a user who returns within 1 day as both D1 and D7", () => {
    const notes = [
      note("u1", "2026-01-01T00:00:00Z"),
      note("u1", "2026-01-01T12:00:00Z"),
    ];
    const result = computeReturnRate(notes);
    expect(result.activatedUsers).toBe(1);
    expect(result.d1Returned).toBe(1);
    expect(result.d7Returned).toBe(1);
    expect(result.d1Rate).toBe(1);
    expect(result.d7Rate).toBe(1);
  });

  it("counts a user who returns on day 8 as neither D1 nor D7", () => {
    const notes = [
      note("u2", "2026-01-01T00:00:00Z"),
      note("u2", "2026-01-09T00:00:00Z"), // 8 days later
    ];
    const result = computeReturnRate(notes);
    expect(result.activatedUsers).toBe(1);
    expect(result.d1Returned).toBe(0);
    expect(result.d7Returned).toBe(0);
  });

  it("counts a user who returns on day 3 as D7 only, not D1", () => {
    const notes = [
      note("u3", "2026-01-01T00:00:00Z"),
      note("u3", "2026-01-04T00:00:00Z"),
    ];
    const result = computeReturnRate(notes);
    expect(result.d1Returned).toBe(0);
    expect(result.d7Returned).toBe(1);
  });

  it("does not count a user with only 1 note ever as returned", () => {
    const notes = [note("u4", "2026-01-01T00:00:00Z")];
    const result = computeReturnRate(notes);
    expect(result.activatedUsers).toBe(1);
    expect(result.d1Returned).toBe(0);
    expect(result.d7Returned).toBe(0);
  });

  it("computes rates across a mixed population", () => {
    const notes = [
      // u1: returns within a day (D1 + D7)
      note("u1", "2026-01-01T00:00:00Z"),
      note("u1", "2026-01-01T10:00:00Z"),
      // u2: returns on day 8 (neither)
      note("u2", "2026-01-01T00:00:00Z"),
      note("u2", "2026-01-09T00:00:00Z"),
      // u3: only 1 note ever
      note("u3", "2026-01-01T00:00:00Z"),
      // u4: exactly at the 1-day boundary
      note("u4", "2026-01-01T00:00:00Z"),
      note("u4", "2026-01-02T00:00:00Z"),
    ];
    const result = computeReturnRate(notes);
    expect(result.activatedUsers).toBe(4);
    expect(result.d1Returned).toBe(2); // u1, u4
    expect(result.d7Returned).toBe(2); // u1, u4
    expect(result.d1Rate).toBe(0.5);
    expect(result.d7Rate).toBe(0.5);
  });

  it("uses only the first two notes to determine return timing, order independent of array order", () => {
    // Notes for a user given out of chronological order.
    const notes = [
      note("u1", "2026-01-01T12:00:00Z"),
      note("u1", "2026-01-01T00:00:00Z"),
      note("u1", "2026-02-01T00:00:00Z"), // a later 3rd note shouldn't matter
    ];
    const result = computeReturnRate(notes);
    expect(result.d1Returned).toBe(1);
  });
});

describe("computeNotesPerActiveUserPerWeek", () => {
  it("returns an empty array for zero notes", () => {
    expect(computeNotesPerActiveUserPerWeek([])).toEqual([]);
  });

  it("buckets notes into the correct Monday-starting UTC week", () => {
    // 2026-01-05 is a Monday, 2026-01-11 is the following Sunday.
    const notes = [
      note("u1", "2026-01-05T00:00:00Z"),
      note("u1", "2026-01-07T00:00:00Z"),
      note("u2", "2026-01-11T23:59:59Z"),
      // Next week
      note("u1", "2026-01-12T00:00:00Z"),
    ];
    const result = computeNotesPerActiveUserPerWeek(notes);
    expect(result).toHaveLength(2);

    const week1 = result[0];
    expect(week1.weekStart).toBe("2026-01-05");
    expect(week1.activeUsers).toBe(2);
    expect(week1.totalNotes).toBe(3);
    expect(week1.notesPerActiveUser).toBeCloseTo(1.5);

    const week2 = result[1];
    expect(week2.weekStart).toBe("2026-01-12");
    expect(week2.activeUsers).toBe(1);
    expect(week2.totalNotes).toBe(1);
    expect(week2.notesPerActiveUser).toBe(1);
  });

  it("sorts weeks ascending regardless of input order", () => {
    const notes = [
      note("u1", "2026-02-02T00:00:00Z"),
      note("u1", "2026-01-05T00:00:00Z"),
    ];
    const result = computeNotesPerActiveUserPerWeek(notes);
    expect(result[0].weekStart < result[1].weekStart).toBe(true);
  });
});

describe("computeTimeToFirstRecording", () => {
  const users: UserRow[] = [
    { id: "u1", email: "alice@example.com" },
    { id: "u2", email: "bob@example.com" },
    { id: "u3", email: "carol@example.com" },
  ];

  it("returns zeroed results for no data", () => {
    const result = computeTimeToFirstRecording([], [], []);
    expect(result.perUser).toEqual([]);
    expect(result.medianHours).toBe(0);
    expect(result.meanHours).toBe(0);
  });

  it("computes hours from invite to first note", () => {
    const waitlist: WaitlistRow[] = [
      { email: "alice@example.com", invitedAt: "2026-01-01T00:00:00Z" },
    ];
    const notes = [note("u1", "2026-01-02T00:00:00Z")];
    const result = computeTimeToFirstRecording(notes, waitlist, users);
    expect(result.perUser).toHaveLength(1);
    expect(result.perUser[0].hoursToFirstRecording).toBeCloseTo(24);
    expect(result.medianHours).toBeCloseTo(24);
    expect(result.meanHours).toBeCloseTo(24);
  });

  it("uses the earliest note as the first recording, ignoring later ones", () => {
    const waitlist: WaitlistRow[] = [
      { email: "alice@example.com", invitedAt: "2026-01-01T00:00:00Z" },
    ];
    const notes = [
      note("u1", "2026-01-05T00:00:00Z"),
      note("u1", "2026-01-02T00:00:00Z"), // earlier, out of order
    ];
    const result = computeTimeToFirstRecording(notes, waitlist, users);
    expect(result.perUser[0].hoursToFirstRecording).toBeCloseTo(24);
  });

  it("matches waitlist to auth.users by email case-insensitively", () => {
    const waitlist: WaitlistRow[] = [
      { email: "Alice@Example.com", invitedAt: "2026-01-01T00:00:00Z" },
    ];
    const notes = [note("u1", "2026-01-01T12:00:00Z")];
    const result = computeTimeToFirstRecording(notes, waitlist, users);
    expect(result.perUser).toHaveLength(1);
  });

  it("skips a user with no matching waitlist row", () => {
    const waitlist: WaitlistRow[] = [];
    const notes = [note("u1", "2026-01-01T00:00:00Z")];
    const result = computeTimeToFirstRecording(notes, waitlist, users);
    expect(result.perUser).toEqual([]);
  });

  it("skips a waitlist row with no invited_at yet", () => {
    const waitlist: WaitlistRow[] = [{ email: "alice@example.com", invitedAt: null }];
    const notes = [note("u1", "2026-01-01T00:00:00Z")];
    const result = computeTimeToFirstRecording(notes, waitlist, users);
    expect(result.perUser).toEqual([]);
  });

  it("skips an invited user who has not recorded yet", () => {
    const waitlist: WaitlistRow[] = [
      { email: "alice@example.com", invitedAt: "2026-01-01T00:00:00Z" },
    ];
    const result = computeTimeToFirstRecording([], waitlist, users);
    expect(result.perUser).toEqual([]);
  });

  it("computes median across an odd number of users", () => {
    const waitlist: WaitlistRow[] = [
      { email: "alice@example.com", invitedAt: "2026-01-01T00:00:00Z" },
      { email: "bob@example.com", invitedAt: "2026-01-01T00:00:00Z" },
      { email: "carol@example.com", invitedAt: "2026-01-01T00:00:00Z" },
    ];
    const notes = [
      note("u1", "2026-01-01T01:00:00Z"), // 1h
      note("u2", "2026-01-01T05:00:00Z"), // 5h
      note("u3", "2026-01-02T00:00:00Z"), // 24h
    ];
    const result = computeTimeToFirstRecording(notes, waitlist, users);
    expect(result.medianHours).toBeCloseTo(5);
    expect(result.meanHours).toBeCloseTo(10);
  });
});

describe("computeVanityMetrics", () => {
  it("counts waitlist rows and notes regardless of relationship between them", () => {
    const waitlist: WaitlistRow[] = [
      { email: "a@example.com", invitedAt: null },
      { email: "b@example.com", invitedAt: "2026-01-01T00:00:00Z" },
    ];
    const notes = [note("u1", "2026-01-01T00:00:00Z"), note("u2", "2026-01-01T00:00:00Z")];
    const result = computeVanityMetrics(waitlist, notes);
    expect(result).toEqual({ waitlistSignups: 2, totalNotes: 2 });
  });

  it("handles zero data", () => {
    expect(computeVanityMetrics([], [])).toEqual({ waitlistSignups: 0, totalNotes: 0 });
  });
});
