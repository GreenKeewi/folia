import { describe, expect, it, vi, beforeEach } from "vitest";

const mockDelete = vi.fn();
const mockFrom = vi.fn(() => ({ delete: mockDelete }));
const mockCreateServiceRoleClient = vi.fn(() => ({ from: mockFrom }));

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => mockCreateServiceRoleClient(),
}));

import { GET, POST } from "./route";

const URL_ = "http://localhost/api/cron/sweep-archive";

function authorizedRequest(method: string, token: string) {
  return new Request(URL_, {
    method,
    headers: { authorization: `Bearer ${token}` },
  });
}

describe("/api/cron/sweep-archive", () => {
  let notDeadlineMock: ReturnType<typeof vi.fn>;
  let notArchivedMock: ReturnType<typeof vi.fn>;
  let ltMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", "test-secret");
    mockDelete.mockReset();
    mockFrom.mockClear();
    mockCreateServiceRoleClient.mockReset();
    mockCreateServiceRoleClient.mockReturnValue({ from: mockFrom });

    notArchivedMock = vi.fn().mockResolvedValue({ error: null, count: 3 });
    notDeadlineMock = vi.fn(() => ({ not: notArchivedMock }));
    ltMock = vi.fn(() => ({ not: notDeadlineMock }));
    mockDelete.mockReturnValue({ lt: ltMock });
  });

  it("rejects a POST without the correct secret", async () => {
    const response = await POST(authorizedRequest("POST", "wrong-secret"));
    expect(response.status).toBe(401);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("rejects a request with no secret configured at all", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const response = await POST(authorizedRequest("POST", ""));
    expect(response.status).toBe(401);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("deletes archived notes past their scheduled_delete_at when the secret matches", async () => {
    const response = await POST(authorizedRequest("POST", "test-secret"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: 3 });
    expect(mockDelete).toHaveBeenCalledWith({ count: "exact" });
    expect(ltMock).toHaveBeenCalledWith(
      "scheduled_delete_at",
      expect.any(String),
    );
    // Null deadlines must be excluded explicitly, never left to implicit
    // null-exclusion in a hard-delete query.
    expect(notDeadlineMock).toHaveBeenCalledWith(
      "scheduled_delete_at",
      "is",
      null,
    );
    // Defense in depth: only still-archived notes may ever be swept, so a
    // restored note with a lingering deadline can never be deleted.
    expect(notArchivedMock).toHaveBeenCalledWith("archived_at", "is", null);
  });

  it("answers GET identically, since Vercel Cron invokes endpoints with GET", async () => {
    notArchivedMock.mockResolvedValue({ error: null, count: 0 });

    const response = await GET(authorizedRequest("GET", "test-secret"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: 0 });
  });

  it("returns 500 when the delete errors", async () => {
    notArchivedMock.mockResolvedValue({
      error: { message: "boom" },
      count: null,
    });

    const response = await POST(authorizedRequest("POST", "test-secret"));

    expect(response.status).toBe(500);
  });

  it("returns a controlled 500 when the service-role client cannot be created", async () => {
    mockCreateServiceRoleClient.mockImplementation(() => {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    });

    const response = await POST(authorizedRequest("POST", "test-secret"));

    expect(response.status).toBe(500);
    expect(mockFrom).not.toHaveBeenCalled();
  });
});
