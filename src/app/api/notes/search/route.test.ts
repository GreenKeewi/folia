import { describe, expect, it, vi } from "vitest";

const listNotesMock = vi.fn(async (..._args: unknown[]) => [] as unknown[]);
const getCurrentUserMock = vi.fn(
  async (..._args: unknown[]) => ({ id: "user-1", email: "a@b.com" }) as { id: string; email: string } | null,
);

vi.mock("@/lib/notes/queries", () => ({
  listNotes: (...args: unknown[]) => listNotesMock(...args),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({})),
  getCurrentUser: (...args: unknown[]) => getCurrentUserMock(...args),
}));

import { GET } from "./route";

describe("GET /api/notes/search", () => {
  it("returns 401 when signed out", async () => {
    getCurrentUserMock.mockResolvedValueOnce(null as never);
    const request = new Request("http://localhost/api/notes/search");

    const response = await GET(request);

    expect(response.status).toBe(401);
  });
});
