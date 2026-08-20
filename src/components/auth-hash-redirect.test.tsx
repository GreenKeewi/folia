import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const getSession = vi.fn();
const createBrowserSupabaseClient = vi.fn(() => ({ auth: { getSession } }));
const replace = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: () => createBrowserSupabaseClient(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
}));

import { AuthHashRedirect } from "./auth-hash-redirect";

describe("AuthHashRedirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    window.location.hash = "";
  });

  it("does nothing when there is no access_token hash", () => {
    window.location.hash = "";

    render(<AuthHashRedirect />);

    expect(createBrowserSupabaseClient).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("sends a recovered session to the notes gallery", async () => {
    window.location.hash = "#access_token=abc&type=magiclink";
    getSession.mockResolvedValue({
      data: { session: { access_token: "abc" } },
      error: null,
    });

    render(<AuthHashRedirect />);

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/notes"));
  });

  it("sends to sign-up with an error when no session is found", async () => {
    window.location.hash = "#access_token=abc&type=magiclink";
    getSession.mockResolvedValue({ data: { session: null }, error: null });

    render(<AuthHashRedirect />);

    await vi.waitFor(() =>
      expect(replace).toHaveBeenCalledWith(
        "/sign-up?error=Something%20went%20wrong.%20Please%20try%20again.",
      ),
    );
  });
});
