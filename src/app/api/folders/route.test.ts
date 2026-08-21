import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

const createFolder = vi.fn();

vi.mock("@/lib/notes/queries", () => ({
  createFolder: (...args: unknown[]) => createFolder(...args),
}));

import { POST } from "./route";

function postRequest(raw: string | undefined) {
  return new Request("http://localhost/api/folders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw,
  });
}

describe("POST /api/folders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a folder and returns it for a signed-in user", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    createFolder.mockResolvedValue({ id: "folder-1", name: "Biology" });

    const response = await POST(postRequest(JSON.stringify({ name: "Biology" })));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      folder: { id: "folder-1", name: "Biology" },
    });
    expect(createFolder).toHaveBeenCalledWith(
      { client: true },
      { userId: "user-1", name: "Biology" },
    );
  });

  it("trims the folder name before saving", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({});
    createFolder.mockResolvedValue({ id: "folder-1", name: "Biology" });

    await POST(postRequest(JSON.stringify({ name: "  Biology  " })));

    expect(createFolder).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ name: "Biology" }),
    );
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await POST(postRequest(JSON.stringify({ name: "Biology" })));

    expect(response.status).toBe(401);
    expect(createFolder).not.toHaveBeenCalled();
  });

  it("returns 400 for a malformed JSON body", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    const response = await POST(postRequest("not json"));

    expect(response.status).toBe(400);
  });

  it.each([
    ["a missing name", {}],
    ["a non-string name", { name: 42 }],
    ["a blank name", { name: "   " }],
  ])("returns 400 for %s", async (_label, body) => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    const response = await POST(postRequest(JSON.stringify(body)));

    expect(response.status).toBe(400);
    expect(createFolder).not.toHaveBeenCalled();
  });

  it("returns 500 without leaking internals when creation fails", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({});
    createFolder.mockRejectedValue(new Error("connection refused"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const response = await POST(postRequest(JSON.stringify({ name: "Biology" })));

      expect(response.status).toBe(500);
      const body = await response.json();
      expect(JSON.stringify(body)).not.toContain("connection refused");
    } finally {
      errorSpy.mockRestore();
    }
  });
});
