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
    render(<SettingsFormSection initialRetentionDays={30} />);
    expect(screen.getByRole("radio", { checked: true })).toHaveAttribute(
      "value",
      "30",
    );
  });

  it("PUTs the selected retention days to /api/settings on save", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(jsonResponse(true));

    render(<SettingsFormSection initialRetentionDays={30} />);

    const radios = screen.getAllByRole("radio");
    const other = radios.find((r) => (r as HTMLInputElement).value !== "30");
    if (other) await user.click(other);

    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(fetch).toHaveBeenCalledWith("/api/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        archiveRetentionDays: Number((other as HTMLInputElement).value),
      }),
    });
  });

  it("shows an error message when the save request fails", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(jsonResponse(false));

    render(<SettingsFormSection initialRetentionDays={30} />);
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /could not save your settings/i,
    );
  });
});
