import { beforeEach, describe, expect, it, vi } from "vitest";

const maybeSingle = vi.fn();
const eq = vi.fn(() => ({ maybeSingle }));
const select = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ select }));
const signInWithOtp = vi.fn();
const createServiceRoleClient = vi.fn(() => ({ from, auth: { signInWithOtp } }));

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => createServiceRoleClient(),
}));

import { POST } from "./route";

function postRequest(body: unknown) {
  return new Request("http://localhost/api/auth/request-signin", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/request-signin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    createServiceRoleClient.mockImplementation(() => ({
      from,
      auth: { signInWithOtp },
    }));
    maybeSingle.mockResolvedValue({ data: { status: "invited" }, error: null });
    signInWithOtp.mockResolvedValue({ error: null });
  });

  it("sends a magic link for an invited email", async () => {
    const response = await POST(postRequest({ email: "Nadia@Example.com" }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      email: "nadia@example.com",
    });
    expect(from).toHaveBeenCalledWith("waitlist");
    expect(eq).toHaveBeenCalledWith("email", "nadia@example.com");
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: "nadia@example.com",
      options: {
        shouldCreateUser: true,
        emailRedirectTo: "http://localhost/auth/callback",
      },
    });
  });

  it("sends a magic link for an already-active account", async () => {
    maybeSingle.mockResolvedValue({ data: { status: "active" }, error: null });

    const response = await POST(postRequest({ email: "nadia@example.com" }));

    expect(response.status).toBe(200);
    expect(signInWithOtp).toHaveBeenCalled();
  });

  it("rejects an email that is not on the waitlist at all", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });

    const response = await POST(postRequest({ email: "stranger@example.com" }));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error:
        "That email doesn't have an invite yet. Join the waitlist and we'll be in touch.",
    });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("rejects a waitlisted email that has not been invited yet", async () => {
    maybeSingle.mockResolvedValue({ data: { status: "pending" }, error: null });

    const response = await POST(postRequest({ email: "nadia@example.com" }));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error:
        "That email doesn't have an invite yet. Join the waitlist and we'll be in touch.",
    });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it.each([
    ["missing @", "nadia.example.com"],
    ["missing domain dot", "nadia@example"],
    ["empty string", ""],
    ["whitespace only", "   "],
  ])("rejects an invalid email (%s) with 400", async (_label, email) => {
    const response = await POST(postRequest({ email }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Please enter a valid email address.",
    });
    expect(createServiceRoleClient).not.toHaveBeenCalled();
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("rejects a non-string email with 400", async () => {
    const response = await POST(postRequest({ email: 42 }));

    expect(response.status).toBe(400);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it("rejects a malformed JSON body with 400", async () => {
    const request = new Request("http://localhost/api/auth/request-signin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not json",
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it("returns 500 when the waitlist lookup fails", async () => {
    maybeSingle.mockResolvedValue({
      data: null,
      error: { code: "42P01", message: "relation does not exist" },
    });

    const response = await POST(postRequest({ email: "nadia@example.com" }));

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "Something went wrong. Please try again.",
    });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("returns 500 when the Supabase client cannot be created", async () => {
    createServiceRoleClient.mockImplementation(() => {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    });

    const response = await POST(postRequest({ email: "nadia@example.com" }));

    expect(response.status).toBe(500);
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("returns 500 instead of crashing when the redirect URL cannot be resolved", async () => {
    const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    const originalNodeEnv = process.env.NODE_ENV;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    vi.stubEnv("NODE_ENV", "production");

    try {
      const response = await POST(postRequest({ email: "nadia@example.com" }));

      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({
        error: "Something went wrong. Please try again.",
      });
      expect(signInWithOtp).not.toHaveBeenCalled();
    } finally {
      if (originalSiteUrl === undefined) {
        delete process.env.NEXT_PUBLIC_SITE_URL;
      } else {
        process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
      }
      vi.stubEnv("NODE_ENV", originalNodeEnv ?? "test");
    }
  });

  it("surfaces a Supabase Auth failure as a 502", async () => {
    signInWithOtp.mockResolvedValue({
      error: { message: "rate limit exceeded" },
    });

    const response = await POST(postRequest({ email: "nadia@example.com" }));

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: "Couldn't send your sign-in link. Please try again.",
    });
  });
});
