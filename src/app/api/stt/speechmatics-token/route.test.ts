import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
}));

import { POST } from "./route";

const ORIGINAL_ENV = { ...process.env };

describe("POST /api/stt/speechmatics-token", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    process.env = { ...ORIGINAL_ENV };
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await POST();

    expect(response.status).toBe(401);
  });

  it("returns 503 when no Speechmatics API key is configured", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    delete process.env.SPEECHMATICS_API_KEY;

    const response = await POST();

    expect(response.status).toBe(503);
  });

  it("mints a token using the default realtime url", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    process.env.SPEECHMATICS_API_KEY = "secret-key";
    delete process.env.SPEECHMATICS_RT_URL;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ key_value: "temp-token" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST();

    expect(fetchMock).toHaveBeenCalledWith(
      "https://mp.speechmatics.com/v1/api_keys?type=rt",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer secret-key" }),
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      token: "temp-token",
      url: "wss://eu.rt.speechmatics.com/v2",
    });
  });

  it("uses a configured realtime url override", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    process.env.SPEECHMATICS_API_KEY = "secret-key";
    process.env.SPEECHMATICS_RT_URL = "wss://custom.example.com/v2";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ key_value: "temp-token" }),
      }),
    );

    const response = await POST();

    const body = await response.json();
    expect(body.url).toBe("wss://custom.example.com/v2");
  });

  it("returns 429 when the upstream rate-limits the request", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    process.env.SPEECHMATICS_API_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 429 }),
    );

    const response = await POST();

    expect(response.status).toBe(429);
  });

  it("returns 502 for other upstream failures", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    process.env.SPEECHMATICS_API_KEY = "secret-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 500 }),
    );

    const response = await POST();

    expect(response.status).toBe(502);
  });
});
