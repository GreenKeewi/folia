import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SettingsForm } from "./settings-form";

describe("SettingsForm", () => {
  it("shows the current retention setting", () => {
    render(
      <SettingsForm initialRetentionDays={30} initialSummaryMode="detail" onSave={vi.fn()} />,
    );
    expect(screen.getByRole("radio", { name: /30 days/i })).toBeChecked();
  });

  it("shows the current default summary mode", () => {
    render(
      <SettingsForm initialRetentionDays={30} initialSummaryMode="short" onSave={vi.fn()} />,
    );
    expect(screen.getByRole("radio", { name: /^short$/i })).toBeChecked();
  });

  it("calls onSave with the newly selected retention period and summary mode", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <SettingsForm initialRetentionDays={30} initialSummaryMode="detail" onSave={onSave} />,
    );
    await user.click(screen.getByRole("radio", { name: /90 days/i }));
    await user.click(screen.getByRole("radio", { name: /^short$/i }));
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(onSave).toHaveBeenCalledWith({ archiveRetentionDays: 90, defaultSummaryMode: "short" });
  });

  it("explains that the change is not retroactive", () => {
    render(
      <SettingsForm initialRetentionDays={30} initialSummaryMode="detail" onSave={vi.fn()} />,
    );
    expect(screen.getByText(/already-archived notes/i)).toBeInTheDocument();
  });

  it("shows an error instead of failing silently when the save rejects", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockRejectedValue(new Error("db down"));
    render(
      <SettingsForm initialRetentionDays={30} initialSummaryMode="detail" onSave={onSave} />,
    );
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByText(/could not save/i)).toBeInTheDocument();
  });
});
