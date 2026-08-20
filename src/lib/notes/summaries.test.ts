import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clearCachedSummaries, getCachedSummary, saveSummary } from "./summaries";

type Call = [string, unknown[]];
type Result = { data: unknown; error: unknown };

interface Builder {
  calls: Call[];
  [method: string]: unknown;
}

const CHAINED = ["select", "eq", "upsert", "delete"];
const TERMINAL = ["maybeSingle"];

function builder(...results: Result[]): Builder {
  const queue = [...results];
  const next = () => (queue.length > 1 ? queue.shift()! : queue[0]);
  const calls: Call[] = [];

  const stub: Builder = {
    calls,
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(next()).then(resolve),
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
  return { from: vi.fn((name: string) => tables[name]) } as unknown as SupabaseClient;
}

const ok = (data: unknown): Result => ({ data, error: null });

describe("getCachedSummary", () => {
  it("returns the cached content when a row exists", async () => {
    const table = builder(ok({ content: { text: "cached summary" } }));

    await expect(
      getCachedSummary(client({ note_summaries: table }), "note-1", "detail"),
    ).resolves.toEqual({ text: "cached summary" });

    expect(callsTo(table, "eq")).toEqual([
      ["note_id", "note-1"],
      ["mode", "detail"],
    ]);
  });

  it("returns null when nothing is cached yet", async () => {
    const table = builder(ok(null));
    await expect(
      getCachedSummary(client({ note_summaries: table }), "note-1", "short"),
    ).resolves.toBeNull();
  });

  it("throws when the query errors", async () => {
    const table = builder({ data: null, error: { message: "boom" } });
    await expect(
      getCachedSummary(client({ note_summaries: table }), "note-1", "short"),
    ).rejects.toThrow("boom");
  });
});

describe("saveSummary", () => {
  it("upserts the note/mode content", async () => {
    const table = builder(ok(null));
    await expect(
      saveSummary(client({ note_summaries: table }), "note-1", "explainer", {
        text: "explained",
      }),
    ).resolves.toBeUndefined();

    const [upsertArgs] = callsTo(table, "upsert");
    expect(upsertArgs[0]).toMatchObject({
      note_id: "note-1",
      mode: "explainer",
      content: { text: "explained" },
    });
  });

  it("throws when the upsert errors", async () => {
    const table = builder({ data: null, error: { message: "nope" } });
    await expect(
      saveSummary(client({ note_summaries: table }), "note-1", "detail", { text: "x" }),
    ).rejects.toThrow("nope");
  });
});

describe("clearCachedSummaries", () => {
  it("deletes every cached mode for a note", async () => {
    const table = builder(ok(null));
    await expect(
      clearCachedSummaries(client({ note_summaries: table }), "note-1"),
    ).resolves.toBeUndefined();
    expect(callsTo(table, "eq")).toEqual([["note_id", "note-1"]]);
  });

  it("throws when the delete errors", async () => {
    const table = builder({ data: null, error: { message: "fail" } });
    await expect(
      clearCachedSummaries(client({ note_summaries: table }), "note-1"),
    ).rejects.toThrow("fail");
  });
});
