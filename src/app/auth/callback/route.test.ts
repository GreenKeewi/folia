import { beforeEach, describe, expect, it, vi } from "vitest";

const exchangeCodeForSession = vi.fn();
const verifyOtp = vi.fn();
const getUser = vi.fn();
const signOut = vi.fn();
const createServerSupabaseClient = vi.fn(async () => ({
  auth: { exchangeCodeForSession, verifyOtp, getUser, signOut },
}));

const maybeSingle = vi.fn();
const eq = vi.fn(() => ({ maybeSingle }));
const select = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ select }));
const createServiceRoleClient = vi.fn(() => ({ from }));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: () => createServerSupabaseClient(),
  createServiceRoleClient: () => createServiceRoleClient(),
}));

import { GET } from "./route";

function callbackRequest(query: string) {
  return new Request(`http://localhost/auth/callback${query}`);
}

describe("GET /auth/callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    createServerSupabaseClient.mockImplementation(async () => ({
      auth: { exchangeCodeForSession, verifyOtp, getUser, signOut },
    }));
    createServiceRoleClient.mockImplementation(() => ({ from }));
    exchangeCodeForSession.mockResolvedValue({ error: null });
    verifyOtp.mockResolvedValue({ error: null });
    getUser.mockResolvedValue({ data: { user: { email: "nadia@example.com" } } });
    signOut.mockResolvedValue({ error: null });
    maybeSingle.mockResolvedValue({ data: { status: "invited" }, error: null });
  });

  it("exchanges a valid code and redirects to the notes gallery when invited", async () => {
    const response = await GET(callbackRequest("?code=valid-code"));

    expect(exchangeCodeForSession).toHaveBeenCalledWith("valid-code");
    expect(from).toHaveBeenCalledWith("waitlist");
    expect(eq).toHaveBeenCalledWith("email", "nadia@example.com");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/notes");
  });

  it("verifies a token_hash link and redirects to the notes gallery when invited", async () => {
    const response = await GET(
      callbackRequest("?token_hash=abc123&type=magiclink"),
    );

    expect(verifyOtp).toHaveBeenCalledWith({
      token_hash: "abc123",
      type: "magiclink",
    });
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe("http://localhost/notes");
  });

  it("defaults the OTP type to email when the link omits it", async () => {
    await GET(callbackRequest("?token_hash=abc123"));

    expect(verifyOtp).toHaveBeenCalledWith({
      token_hash: "abc123",
      type: "email",
    });
  });

  it("redirects to sign-up with an error when the code is missing", async () => {
    const response = await GET(callbackRequest(""));

    expect(exchangeCodeForSession).not.toHaveBeenCalled();
    expect(verifyOtp).not.toHaveBeenCalled();

    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/sign-up");
    expect(location.searchParams.get("error")).toMatch(/invalid or incomplete/i);
  });

  it("redirects to sign-up with an error when the exchange fails", async () => {
    exchangeCodeForSession.mockResolvedValue({
      error: { message: "invalid grant" },
    });

    const response = await GET(callbackRequest("?code=expired-code"));

    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/sign-up");
    expect(location.searchParams.get("error")).toMatch(/expired/i);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("redirects to sign-up rather than crashing when the client throws", async () => {
    createServerSupabaseClient.mockImplementation(async () => {
      throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
    });

    const response = await GET(callbackRequest("?code=valid-code"));

    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/sign-up");
    expect(location.searchParams.get("error")).toMatch(/something went wrong/i);
  });

  describe("post-auth invite gate (used by both magic link and OAuth providers like Apple)", () => {
    it("signs out and redirects when the authenticated email is not on the waitlist", async () => {
      maybeSingle.mockResolvedValue({ data: null, error: null });

      const response = await GET(callbackRequest("?code=apple-code"));

      expect(signOut).toHaveBeenCalled();
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname).toBe("/sign-up");
      expect(location.searchParams.get("error")).toMatch(/doesn't have an invite/i);
    });

    it("signs out and redirects when the authenticated email is only 'pending'", async () => {
      maybeSingle.mockResolvedValue({ data: { status: "pending" }, error: null });

      const response = await GET(callbackRequest("?code=apple-code"));

      expect(signOut).toHaveBeenCalled();
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname).toBe("/sign-up");
      expect(location.searchParams.get("error")).toMatch(/doesn't have an invite/i);
    });

    it("proceeds to the notes gallery when the authenticated email is 'active'", async () => {
      maybeSingle.mockResolvedValue({ data: { status: "active" }, error: null });

      const response = await GET(callbackRequest("?code=apple-code"));

      expect(signOut).not.toHaveBeenCalled();
      expect(response.headers.get("location")).toBe("http://localhost/notes");
    });

    it("signs out and redirects when there is no session user at all", async () => {
      getUser.mockResolvedValue({ data: { user: null } });

      const response = await GET(callbackRequest("?code=apple-code"));

      expect(signOut).toHaveBeenCalled();
      expect(from).not.toHaveBeenCalled();
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname).toBe("/sign-up");
    });

    it("signs out and redirects gracefully when the waitlist lookup errors", async () => {
      maybeSingle.mockResolvedValue({
        data: null,
        error: { code: "42P01", message: "relation does not exist" },
      });

      const response = await GET(callbackRequest("?code=apple-code"));

      expect(signOut).toHaveBeenCalled();
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname).toBe("/sign-up");
      expect(location.searchParams.get("error")).toMatch(/something went wrong/i);
    });

    it("signs out and redirects gracefully when the service-role client cannot be created", async () => {
      createServiceRoleClient.mockImplementation(() => {
        throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
      });

      const response = await GET(callbackRequest("?code=apple-code"));

      expect(signOut).toHaveBeenCalled();
      const location = new URL(response.headers.get("location")!);
      expect(location.pathname).toBe("/sign-up");
      expect(location.searchParams.get("error")).toMatch(/something went wrong/i);
    });
  });
});
