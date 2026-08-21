import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestFinalization } from "./client";
import type { FinalizedNote } from "./types";

function baseFinalizedNote(): FinalizedNote {
  return {
    title: "Title",
    summary: "Summary",
    tags: ["tag"],
    subject: null,
    todos: [],
    educational: { isEducational: false, score: 0, signals: [], counterSignals: [] },
    studyGuide: null,
    flashcards: null,
    errors: [],
  };
}

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body } as Response;
}

describe("requestFinalization", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("returns the note on a successful response", async () => {
    const note = baseFinalizedNote();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ note })),
    );

    const result = await requestFinalization({ transcript: "hello" });

    expect(result).toEqual(note);
    expect(fetch).toHaveBeenCalledWith(
      "/api/notes/finalize",
      expect.objectContaining({
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transcript: "hello" }),
      }),
    );
  });

  it("throws a connection error when fetch itself rejects", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );

    await expect(requestFinalization({ transcript: "hello" })).rejects.toThrow(
      "We couldn't reach Folia to finish this note. Check your connection and try again.",
    );
  });

  it("throws the server's error message when the response is not ok", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "quota exceeded" }, false, 429)),
    );

    await expect(requestFinalization({ transcript: "hello" })).rejects.toThrow(
      "quota exceeded",
    );
  });

  it("throws the generic error when the response is not ok and has no error body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(null, false, 500)),
    );

    await expect(requestFinalization({ transcript: "hello" })).rejects.toThrow(
      "We couldn't finish this note. Your transcript is still here — try again.",
    );
  });

  it("throws the generic error when the body can't be parsed as JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => {
          throw new Error("bad json");
        },
      })) as unknown as typeof fetch,
    );

    await expect(requestFinalization({ transcript: "hello" })).rejects.toThrow(
      "We couldn't finish this note. Your transcript is still here — try again.",
    );
  });

  it("throws the generic error when the ok body has no note field", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ unexpected: true })),
    );

    await expect(requestFinalization({ transcript: "hello" })).rejects.toThrow(
      "We couldn't finish this note. Your transcript is still here — try again.",
    );
  });
});
