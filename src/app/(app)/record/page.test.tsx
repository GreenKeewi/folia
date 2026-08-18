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

vi.mock("@/components/record/record-screen", () => ({
  RecordScreen: () => <div data-testid="record-screen" />,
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

  it("renders the record screen for a signed-in user", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1", email: "n@example.com" });

    render(await RecordPage());

    expect(screen.getByTestId("record-screen")).toBeInTheDocument();
    expect(redirect).not.toHaveBeenCalled();
  });
});
