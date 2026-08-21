import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsFormSection } from "./settings-form-section";

function jsonResponse(ok: boolean) {
  return { ok } as Response;
}

describe("SettingsFormSection", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders the settings form with the initial retention value selected", () => {
    render(
      <SettingsFormSection
        initialRetentionDays={30}
        initialSummaryMode="detail"
      />,
    );
    expect(
      screen.getByRole("radio", { name: "30 days", checked: true }),
    ).toBeInTheDocument();
  });

  it("renders the settings form with the initial summary mode selected", () => {
    render(
      <SettingsFormSection
        initialRetentionDays={30}
        initialSummaryMode="explainer"
      />,
    );
    expect(
      screen.getByRole("radio", { name: "Explainer", checked: true }),
    ).toBeInTheDocument();
  });

  it("PUTs the selected retention days and summary mode to /api/settings on save", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(jsonResponse(true));

    render(
      <SettingsFormSection
        initialRetentionDays={30}
        initialSummaryMode="detail"
      />,
    );

    await user.click(screen.getByRole("radio", { name: "90 days" }));
    await user.click(screen.getByRole("radio", { name: "Short" }));

    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(fetch).toHaveBeenCalledWith("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        archiveRetentionDays: 90,
        defaultSummaryMode: "short",
      }),
    });
  });

  it("shows an error message when the save request fails", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(jsonResponse(false));

    render(
      <SettingsFormSection
        initialRetentionDays={30}
        initialSummaryMode="detail"
      />,
    );
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /could not save your settings/i,
    );
  });
});
