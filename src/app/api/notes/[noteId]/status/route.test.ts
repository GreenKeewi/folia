import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

import { GET } from "./route";

function makeSupabase(row: { status: string; processing_error: string | null } | null) {
  return {
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: row, error: null }),
        }),
      }),
    })),
  };
}

describe("GET /api/notes/[noteId]/status", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ noteId: "note-1" }),
    });

    expect(response.status).toBe(401);
  });

  it("returns the note's processing status", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue(
      makeSupabase({ status: "processing", processing_error: null }),
    );

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ noteId: "note-1" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "processing", processingError: null });
  });

  it("returns 404 for a note that doesn't exist", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue(makeSupabase(null));

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ noteId: "missing" }),
    });

    expect(response.status).toBe(404);
  });
});
