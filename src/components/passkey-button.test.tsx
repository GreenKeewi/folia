import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PasskeyButton } from "./passkey-button";

// The browser client only exists in a real deploy env; in tests it would
// throw on missing env vars. Mock the module and capture the client calls.
const signInWithOAuth = vi.fn();
vi.mock("@/lib/supabase/browser", () => ({
  createSignInClient: () => ({ auth: { signInWithOAuth } }),
}));

describe("PasskeyButton", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("renders a passkey sign-in button", () => {
    render(<PasskeyButton />);

    expect(
      screen.getByRole("button", { name: /sign in with passkey/i }),
    ).toBeInTheDocument();
  });

  it("starts the custom:pocket-id OAuth flow on click", async () => {
    const user = userEvent.setup();
    signInWithOAuth.mockResolvedValue({ data: { url: null }, error: null });

    render(<PasskeyButton />);

    await user.click(screen.getByRole("button", { name: /passkey/i }));

    expect(signInWithOAuth).toHaveBeenCalledTimes(1);
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "custom:pocket-id",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
  });

  it("shows a redirecting state while the redirect starts", async () => {
    const user = userEvent.setup();

    render(<PasskeyButton />);

    await user.click(screen.getByRole("button", { name: /passkey/i }));

    expect(
      await screen.findByRole("button", { name: /redirecting/i }),
    ).toBeDisabled();
  });

  it("re-enables the button when signInWithOAuth resolves with an error", async () => {
    const user = userEvent.setup();
    signInWithOAuth.mockResolvedValue({ data: { url: null }, error: {} });

    render(<PasskeyButton />);

    await user.click(screen.getByRole("button", { name: /passkey/i }));

    // No visible failure state — the button must come back so the email
    // fallback above stays reachable.
    expect(
      await screen.findByRole("button", { name: /sign in with passkey/i }),
    ).toBeEnabled();
  });

  it("re-enables the button when signInWithOAuth rejects", async () => {
    const user = userEvent.setup();
    signInWithOAuth.mockRejectedValue(new Error("network down"));

    render(<PasskeyButton />);

    await user.click(screen.getByRole("button", { name: /passkey/i }));

    expect(
      await screen.findByRole("button", { name: /sign in with passkey/i }),
    ).toBeEnabled();
  });
});
