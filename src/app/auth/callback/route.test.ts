import { beforeEach, describe, expect, it, vi } from "vitest";

const exchangeCodeForSession = vi.fn();
const verifyOtp = vi.fn();
const createServerSupabaseClient = vi.fn(async () => ({
  auth: { exchangeCodeForSession, verifyOtp },
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: () => createServerSupabaseClient(),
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
      auth: { exchangeCodeForSession, verifyOtp },
    }));
    exchangeCodeForSession.mockResolvedValue({ error: null });
    verifyOtp.mockResolvedValue({ error: null });
  });

  it("exchanges a valid code and redirects to the notes gallery", async () => {
    const response = await GET(callbackRequest("?code=valid-code"));

    expect(exchangeCodeForSession).toHaveBeenCalledWith("valid-code");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/notes");
  });

  it("verifies a token_hash link and redirects to the notes gallery", async () => {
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

  it("redirects to sign-up with the expired message when Supabase rejects the link before this route runs", async () => {
    const response = await GET(
      callbackRequest(
        "?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
      ),
    );

    expect(exchangeCodeForSession).not.toHaveBeenCalled();
    expect(verifyOtp).not.toHaveBeenCalled();

    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/sign-up");
    expect(location.searchParams.get("error")).toMatch(/expired/i);
  });

  it("surfaces Supabase's error description for non-expiry pre-route rejections", async () => {
    const response = await GET(
      callbackRequest(
        "?error=access_denied&error_code=otp_disabled&error_description=Signups+not+allowed",
      ),
    );

    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/sign-up");
    expect(location.searchParams.get("error")).toBe("Signups not allowed");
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
});
