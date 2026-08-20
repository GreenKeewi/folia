import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getUserSettings, updateUserSettings } from "./queries";

type Call = [string, unknown[]];
type Result = { data: unknown; error: unknown };

interface Builder {
  calls: Call[];
  [method: string]: unknown;
}

const CHAINED = ["select", "eq", "upsert"];
const TERMINAL = ["single", "maybeSingle"];

// Same chainable PostgREST builder stub as src/lib/notes/queries.test.ts,
// with upsert taking the place of the write methods that file needs.
function builder(...results: Result[]): Builder {
  const queue = [...results];
  const next = () => (queue.length > 1 ? queue.shift()! : queue[0]);
  const calls: Call[] = [];

  const stub: Builder = {
    calls,
    then: (resolve: (value: unknown) => unknown) =>
      Promise.resolve(next()).then(resolve),
  };

  for (const method of CHAINED) {
    stub[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return stub;
    };
  }
  for (const method of TERMINAL) {
    stub[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return Promise.resolve(next());
    };
  }

  return stub;
}

function callsTo(stub: Builder, method: string): unknown[][] {
  return stub.calls.filter(([name]) => name === method).map(([, args]) => args);
}

function client(tables: Record<string, Builder>): SupabaseClient {
  return {
    from: vi.fn((name: string) => tables[name]),
  } as unknown as SupabaseClient;
}

const ok = (data: unknown): Result => ({ data, error: null });

describe("getUserSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the stored retention days when a row exists", async () => {
    const settings = builder(ok({ archive_retention_days: 90 }));

    await expect(
      getUserSettings(client({ user_settings: settings }), "user-1"),
    ).resolves.toEqual({ archiveRetentionDays: 90 });

    expect(callsTo(settings, "select")).toEqual([["archive_retention_days"]]);
    expect(callsTo(settings, "eq")).toEqual([["user_id", "user-1"]]);
  });

  it("returns the default of 30 when no row exists yet", async () => {
    const settings = builder(ok(null));

    await expect(
      getUserSettings(client({ user_settings: settings }), "user-1"),
    ).resolves.toEqual({ archiveRetentionDays: 30 });
  });

  it("throws when the query errors", async () => {
    const settings = builder({ data: null, error: { message: "boom" } });

    await expect(
      getUserSettings(client({ user_settings: settings }), "user-1"),
    ).rejects.toThrow("boom");
  });
});

describe("updateUserSettings", () => {
  it("upserts the retention setting for the user", async () => {
    const settings = builder(ok(null));

    await expect(
      updateUserSettings(client({ user_settings: settings }), "user-1", {
        archiveRetentionDays: 7,
      }),
    ).resolves.toBeUndefined();

    expect(callsTo(settings, "upsert")).toEqual([
      [{ user_id: "user-1", archive_retention_days: 7 }],
    ]);
  });

  it("throws when the upsert errors", async () => {
    const settings = builder({ data: null, error: { message: "nope" } });

    await expect(
      updateUserSettings(client({ user_settings: settings }), "user-1", {
        archiveRetentionDays: 7,
      }),
    ).rejects.toThrow("nope");
  });
});
