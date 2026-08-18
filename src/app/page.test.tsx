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
  useRouter: () => ({ replace: vi.fn() }),
}));

import Home from "./page";

describe("/ (root)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects a signed-in visitor to the notes gallery", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1", email: "n@example.com" });

    await expect(Home()).rejects.toThrow("NEXT_REDIRECT:/notes");
    expect(redirect).toHaveBeenCalledWith("/notes");
  });

  it("renders the landing page for an unauthenticated visitor", async () => {
    getCurrentUser.mockResolvedValue(null);

    render(await Home());

    expect(
      screen.getByRole("heading", { name: /you talk\.\s*folia writes\./i }),
    ).toBeInTheDocument();
    expect(redirect).not.toHaveBeenCalled();
  });
});
