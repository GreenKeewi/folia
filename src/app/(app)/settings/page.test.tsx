import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();
const getUserSettings = vi.fn();
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

vi.mock("@/lib/settings/queries", () => ({
  getUserSettings: (...args: unknown[]) => getUserSettings(...args),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => redirect(path),
}));

vi.mock("@/components/app-header", () => ({
  AppHeader: () => <div data-testid="app-header" />,
}));

const settingsFormSectionMock = vi.fn((..._args: unknown[]) => (
  <div data-testid="settings-form-section" />
));
vi.mock("@/components/settings/settings-form-section", () => ({
  SettingsFormSection: (...args: unknown[]) => settingsFormSectionMock(...args),
}));

import SettingsPage from "./page";

describe("settings page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createServerSupabaseClient.mockResolvedValue({ client: true });
  });

  it("redirects to sign-in when there is no session", async () => {
    getCurrentUser.mockResolvedValue(null);

    await expect(SettingsPage()).rejects.toThrow("NEXT_REDIRECT:/sign-up");
    expect(redirect).toHaveBeenCalledWith("/sign-up");
    expect(getUserSettings).not.toHaveBeenCalled();
  });

  it("renders the signed-in user's email and retention settings", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1", email: "a@b.com" });
    getUserSettings.mockResolvedValue({ archiveRetentionDays: 30 });

    render(await SettingsPage());

    expect(getUserSettings).toHaveBeenCalledWith({ client: true }, "user-1");
    expect(screen.getByText("Signed in as a@b.com")).toBeInTheDocument();
    expect(settingsFormSectionMock).toHaveBeenCalledWith(
      expect.objectContaining({ initialRetentionDays: 30 }),
      undefined,
    );
  });

  it("links to the block formatting vocabulary showcase page", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1", email: "a@b.com" });
    getUserSettings.mockResolvedValue({ archiveRetentionDays: 30 });

    render(await SettingsPage());

    expect(
      screen.getByRole("link", { name: "View block formatting vocabulary" }),
    ).toHaveAttribute("href", "/format-blocks");
  });
});
