import { describe, expect, it, vi, beforeEach } from "vitest";

const mockGetCurrentUser = vi.fn();
const mockCreateServerSupabaseClient = vi.fn();
const mockGetNote = vi.fn();
const mockGetCachedSummary = vi.fn();
const mockSaveSummary = vi.fn();
const mockGenerateSummary = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => mockGetCurrentUser(),
  createServerSupabaseClient: () => mockCreateServerSupabaseClient(),
}));

vi.mock("@/lib/notes/queries", () => ({
  getNote: (...args: unknown[]) => mockGetNote(...args),
}));

vi.mock("@/lib/notes/summaries", () => ({
  getCachedSummary: (...args: unknown[]) => mockGetCachedSummary(...args),
  saveSummary: (...args: unknown[]) => mockSaveSummary(...args),
}));

vi.mock("@/lib/structure/summary", async () => {
  const actual = await vi.importActual<typeof import("@/lib/structure/summary")>(
    "@/lib/structure/summary",
  );
  return {
    ...actual,
    generateSummary: (...args: unknown[]) => mockGenerateSummary(...args),
  };
});

import { GET } from "./route";

beforeEach(() => {
  mockGetCurrentUser.mockReset();
  mockCreateServerSupabaseClient.mockReset();
  mockGetNote.mockReset();
  mockGetCachedSummary.mockReset();
  mockSaveSummary.mockReset();
  mockGenerateSummary.mockReset();
});

function request(noteId: string, params: Record<string, string>) {
  const url = new URL(`http://localhost/api/notes/${noteId}/summary`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return new Request(url);
}

describe("GET /api/notes/[noteId]/summary", () => {
  it("returns 401 when signed out", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const response = await GET(request("note-1", { mode: "detail" }), {
      params: Promise.resolve({ noteId: "note-1" }),
    });
    expect(response.status).toBe(401);
  });

  it("rejects an invalid mode", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    const response = await GET(request("note-1", { mode: "essay" }), {
      params: Promise.resolve({ noteId: "note-1" }),
    });
    expect(response.status).toBe(400);
  });

  it("returns 404 when the note isn't found or isn't owned by the user", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockCreateServerSupabaseClient.mockResolvedValue({});
    mockGetNote.mockResolvedValue(null);

    const response = await GET(request("note-1", { mode: "detail" }), {
      params: Promise.resolve({ noteId: "note-1" }),
    });
    expect(response.status).toBe(404);
  });

  it("returns the cached summary without calling generateSummary", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockCreateServerSupabaseClient.mockResolvedValue({});
    mockGetNote.mockResolvedValue({
      id: "note-1",
      blocks: [{ type: "transcript", content: { text: "hello world" } }],
    });
    mockGetCachedSummary.mockResolvedValue({ text: "cached" });

    const response = await GET(request("note-1", { mode: "detail" }), {
      params: Promise.resolve({ noteId: "note-1" }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ mode: "detail", content: { text: "cached" }, cached: true });
    expect(mockGenerateSummary).not.toHaveBeenCalled();
  });

  it("generates and caches a summary when nothing is cached", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockCreateServerSupabaseClient.mockResolvedValue({});
    mockGetNote.mockResolvedValue({
      id: "note-1",
      blocks: [{ type: "transcript", content: { text: "hello world" } }],
    });
    mockGetCachedSummary.mockResolvedValue(null);
    mockGenerateSummary.mockResolvedValue({ text: "fresh summary" });

    const response = await GET(request("note-1", { mode: "short" }), {
      params: Promise.resolve({ noteId: "note-1" }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ mode: "short", content: { text: "fresh summary" }, cached: false });
    expect(mockSaveSummary).toHaveBeenCalledWith(
      expect.anything(),
      "note-1",
      "short",
      { text: "fresh summary" },
    );
  });

  it("bypasses the cache when regenerate=1", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockCreateServerSupabaseClient.mockResolvedValue({});
    mockGetNote.mockResolvedValue({
      id: "note-1",
      blocks: [{ type: "transcript", content: { text: "hello world" } }],
    });
    mockGenerateSummary.mockResolvedValue({ text: "regenerated" });

    const response = await GET(request("note-1", { mode: "detail", regenerate: "1" }), {
      params: Promise.resolve({ noteId: "note-1" }),
    });
    expect(response.status).toBe(200);
    expect(mockGetCachedSummary).not.toHaveBeenCalled();
    expect(mockGenerateSummary).toHaveBeenCalled();
  });

  it("returns 422 when the note has no transcript yet", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockCreateServerSupabaseClient.mockResolvedValue({});
    mockGetNote.mockResolvedValue({ id: "note-1", blocks: [] });
    mockGetCachedSummary.mockResolvedValue(null);

    const response = await GET(request("note-1", { mode: "detail" }), {
      params: Promise.resolve({ noteId: "note-1" }),
    });
    expect(response.status).toBe(422);
  });
});
