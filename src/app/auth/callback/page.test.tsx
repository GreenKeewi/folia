import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const exchangeCodeForSession = vi.fn();
const verifyOtp = vi.fn();
const getSession = vi.fn();
const createBrowserSupabaseClient = vi.fn(() => ({
  auth: { exchangeCodeForSession, verifyOtp, getSession },
}));
const replace = vi.fn();

let searchParams = new URLSearchParams();

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: () => createBrowserSupabaseClient(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => searchParams,
}));

import AuthCallbackPage from "./page";

describe("AuthCallbackPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    searchParams = new URLSearchParams();
    window.location.hash = "";
    exchangeCodeForSession.mockResolvedValue({ error: null });
    verifyOtp.mockResolvedValue({ error: null });
    getSession.mockResolvedValue({ data: { session: null }, error: null });
  });

  it("exchanges a valid code and redirects to the notes gallery", async () => {
    searchParams = new URLSearchParams("?code=valid-code");

    render(<AuthCallbackPage />);

    await vi.waitFor(() => {
      expect(exchangeCodeForSession).toHaveBeenCalledWith("valid-code");
      expect(replace).toHaveBeenCalledWith("/notes");
    });
  });

  it("verifies a token_hash link and redirects to the notes gallery", async () => {
    searchParams = new URLSearchParams("?token_hash=abc123&type=magiclink");

    render(<AuthCallbackPage />);

    await vi.waitFor(() => {
      expect(verifyOtp).toHaveBeenCalledWith({
        token_hash: "abc123",
        type: "magiclink",
      });
      expect(exchangeCodeForSession).not.toHaveBeenCalled();
      expect(replace).toHaveBeenCalledWith("/notes");
    });
  });

  it("defaults the OTP type to email when the link omits it", async () => {
    searchParams = new URLSearchParams("?token_hash=abc123");

    render(<AuthCallbackPage />);

    await vi.waitFor(() => {
      expect(verifyOtp).toHaveBeenCalledWith({
        token_hash: "abc123",
        type: "email",
      });
    });
  });

  it("picks up a session Supabase's default template left in the URL hash", async () => {
    window.location.hash = "#access_token=fake&refresh_token=fake&type=magiclink";
    getSession.mockResolvedValue({
      data: { session: { access_token: "fake" } },
      error: null,
    });

    render(<AuthCallbackPage />);

    await vi.waitFor(() => {
      expect(exchangeCodeForSession).not.toHaveBeenCalled();
      expect(verifyOtp).not.toHaveBeenCalled();
      expect(getSession).toHaveBeenCalled();
      expect(replace).toHaveBeenCalledWith("/notes");
    });
  });

  it("redirects to sign-up with an error when nothing usable is in the URL", async () => {
    render(<AuthCallbackPage />);

    await vi.waitFor(() => {
      expect(exchangeCodeForSession).not.toHaveBeenCalled();
      expect(verifyOtp).not.toHaveBeenCalled();
      expect(replace).toHaveBeenCalledWith(
        expect.stringMatching(/^\/sign-up\?error=.*invalid/i),
      );
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /invalid or incomplete/i,
    );
  });

  it("redirects to sign-up with an error when the exchange fails", async () => {
    searchParams = new URLSearchParams("?code=expired-code");
    exchangeCodeForSession.mockResolvedValue({
      error: { message: "invalid grant" },
    });

    render(<AuthCallbackPage />);

    await vi.waitFor(() => {
      expect(replace).toHaveBeenCalledWith(
        expect.stringMatching(/^\/sign-up\?error=.*expired/i),
      );
    });
  });

  it("redirects to sign-up rather than crashing when the client throws", async () => {
    searchParams = new URLSearchParams("?code=valid-code");
    createBrowserSupabaseClient.mockImplementation(() => {
      throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
    });

    render(<AuthCallbackPage />);

    await vi.waitFor(() => {
      expect(replace).toHaveBeenCalledWith(
        expect.stringMatching(/^\/sign-up\?error=.*something%20went%20wrong/i),
      );
    });
  });
});
