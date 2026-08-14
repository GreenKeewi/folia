import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getCurrentUser = vi.fn();
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => redirect(path),
}));

import RecordPage from "./page";

describe("/record", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects an unauthenticated visitor to the sign-up page", async () => {
    getCurrentUser.mockResolvedValue(null);

    await expect(RecordPage()).rejects.toThrow("NEXT_REDIRECT:/sign-up");
    expect(redirect).toHaveBeenCalledWith("/sign-up");
  });

  it("renders the placeholder and a sign-out control for a signed-in user", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1", email: "n@example.com" });

    render(await RecordPage());

    expect(
      screen.getByRole("heading", { name: /record screen coming soon/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/n@example\.com/)).toBeInTheDocument();
    expect(redirect).not.toHaveBeenCalled();

    const signOut = screen.getByRole("button", { name: /sign out/i });
    expect(signOut).toBeInTheDocument();
    expect(signOut.closest("form")).toHaveAttribute("action", "/auth/signout");
  });
});
