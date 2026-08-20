import { describe, expect, it, vi, beforeEach } from "vitest";

const mockGetUserSettings = vi.fn();
const mockUpdateUserSettings = vi.fn();
const mockGetCurrentUser = vi.fn();
const mockCreateServerSupabaseClient = vi.fn();

vi.mock("@/lib/settings/queries", () => ({
  getUserSettings: (...args: unknown[]) => mockGetUserSettings(...args),
  updateUserSettings: (...args: unknown[]) => mockUpdateUserSettings(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => mockGetCurrentUser(),
  createServerSupabaseClient: () => mockCreateServerSupabaseClient(),
}));

import { GET, PUT } from "./route";

beforeEach(() => {
  mockGetUserSettings.mockReset();
  mockUpdateUserSettings.mockReset();
  mockGetCurrentUser.mockReset();
  mockCreateServerSupabaseClient.mockReset();
});

describe("GET /api/settings", () => {
  it("returns the signed-in user's settings", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockCreateServerSupabaseClient.mockResolvedValue({});
    mockGetUserSettings.mockResolvedValue({ archiveRetentionDays: 30 });

    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.archiveRetentionDays).toBe(30);
  });

  it("returns 401 when signed out", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
  });
});

describe("PUT /api/settings", () => {
  it("updates the retention setting", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockCreateServerSupabaseClient.mockResolvedValue({});
    mockUpdateUserSettings.mockResolvedValue(undefined);

    const response = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        body: JSON.stringify({ archiveRetentionDays: 7, defaultSummaryMode: "short" }),
      }),
    );
    expect(response.status).toBe(200);
    expect(mockUpdateUserSettings).toHaveBeenCalledWith(expect.anything(), "user-1", {
      archiveRetentionDays: 7,
      defaultSummaryMode: "short",
    });
  });

  it("rejects a non-numeric archiveRetentionDays", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    const response = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          archiveRetentionDays: "not a number",
          defaultSummaryMode: "detail",
        }),
      }),
    );
    expect(response.status).toBe(400);
  });

  it("rejects an out-of-set archiveRetentionDays like 2147483647", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    const response = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          archiveRetentionDays: 2147483647,
          defaultSummaryMode: "detail",
        }),
      }),
    );
    expect(response.status).toBe(400);
    expect(mockUpdateUserSettings).not.toHaveBeenCalled();
  });

  it("rejects an invalid defaultSummaryMode", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    const response = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        body: JSON.stringify({ archiveRetentionDays: 30, defaultSummaryMode: "essay" }),
      }),
    );
    expect(response.status).toBe(400);
    expect(mockUpdateUserSettings).not.toHaveBeenCalled();
  });

  it("returns 500 when updateUserSettings throws", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockCreateServerSupabaseClient.mockResolvedValue({});
    mockUpdateUserSettings.mockRejectedValue(new Error("db error"));

    const response = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        body: JSON.stringify({ archiveRetentionDays: 30, defaultSummaryMode: "detail" }),
      }),
    );
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error).toBeTruthy();
  });
});

describe("GET /api/settings error handling", () => {
  it("returns 500 when getUserSettings throws", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockCreateServerSupabaseClient.mockResolvedValue({});
    mockGetUserSettings.mockRejectedValue(new Error("db error"));

    const response = await GET();
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error).toBeTruthy();
  });
});
