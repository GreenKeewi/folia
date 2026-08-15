import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const signInWithOAuth = vi.fn();
const createAnonClient = vi.fn(() => ({ auth: { signInWithOAuth } }));

vi.mock("@/lib/supabase/client", () => ({
  createAnonClient: () => createAnonClient(),
}));

import { AppleSignInButton } from "./apple-sign-in-button";

describe("AppleSignInButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    signInWithOAuth.mockResolvedValue({ error: null });
    process.env.NEXT_PUBLIC_SITE_URL = "https://folia.app";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.NEXT_PUBLIC_SITE_URL;
  });

  it("renders a Continue with Apple button", () => {
    render(<AppleSignInButton />);

    expect(
      screen.getByRole("button", { name: /continue with apple/i }),
    ).toBeInTheDocument();
  });

  it("calls signInWithOAuth with the apple provider and trusted redirect URL", async () => {
    const user = userEvent.setup();
    render(<AppleSignInButton />);

    await user.click(screen.getByRole("button", { name: /continue with apple/i }));

    await waitFor(() => {
      expect(signInWithOAuth).toHaveBeenCalledWith({
        provider: "apple",
        options: {
          redirectTo: "https://folia.app/auth/callback",
        },
      });
    });
  });

  it("shows an error message when Supabase returns an error", async () => {
    signInWithOAuth.mockResolvedValue({
      error: { message: "provider not enabled" },
    });
    const user = userEvent.setup();
    render(<AppleSignInButton />);

    await user.click(screen.getByRole("button", { name: /continue with apple/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /couldn't start sign in with apple/i,
    );
  });

  it("shows a network error message when the call throws", async () => {
    signInWithOAuth.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    render(<AppleSignInButton />);

    await user.click(screen.getByRole("button", { name: /continue with apple/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /couldn't reach the server/i,
    );
  });

  it("disables the button while redirecting", async () => {
    let resolveOAuth: (value: { error: null }) => void = () => {};
    signInWithOAuth.mockReturnValue(
      new Promise((resolve) => {
        resolveOAuth = resolve;
      }),
    );
    const user = userEvent.setup();
    render(<AppleSignInButton />);

    await user.click(screen.getByRole("button", { name: /continue with apple/i }));

    const button = await screen.findByRole("button", { name: /redirecting/i });
    expect(button).toBeDisabled();

    resolveOAuth({ error: null });
  });
});
