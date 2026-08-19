import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FilterBar } from "./filter-bar";

const baseFilters = {
  subjectId: null,
  durationBucket: null,
  recentlyEdited: false,
  unreadOnly: false,
};

describe("FilterBar", () => {
  it("renders a Subject option for each subject", () => {
    render(
      <FilterBar
        subjects={[{ id: "s-1", label: "Calculus" }, { id: "s-2", label: "History" }]}
        filters={baseFilters}
        onFiltersChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("option", { name: "Calculus" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "History" })).toBeInTheDocument();
  });

  it("calls onFiltersChange with the selected subject id", async () => {
    const onFiltersChange = vi.fn();
    render(
      <FilterBar
        subjects={[{ id: "s-1", label: "Calculus" }]}
        filters={baseFilters}
        onFiltersChange={onFiltersChange}
      />,
    );
    await userEvent.selectOptions(screen.getByLabelText(/subject/i), "s-1");
    expect(onFiltersChange).toHaveBeenCalledWith({ ...baseFilters, subjectId: "s-1" });
  });

  it("calls onFiltersChange with the selected duration bucket", async () => {
    const onFiltersChange = vi.fn();
    render(
      <FilterBar subjects={[]} filters={baseFilters} onFiltersChange={onFiltersChange} />,
    );
    await userEvent.selectOptions(screen.getByLabelText(/duration/i), "short");
    expect(onFiltersChange).toHaveBeenCalledWith({ ...baseFilters, durationBucket: "short" });
  });

  it("toggles recentlyEdited when the Recently edited chip is clicked", async () => {
    const onFiltersChange = vi.fn();
    render(
      <FilterBar subjects={[]} filters={baseFilters} onFiltersChange={onFiltersChange} />,
    );
    await userEvent.click(screen.getByRole("button", { name: /recently edited/i }));
    expect(onFiltersChange).toHaveBeenCalledWith({ ...baseFilters, recentlyEdited: true });
  });

  it("toggles unreadOnly when the Unread chip is clicked", async () => {
    const onFiltersChange = vi.fn();
    render(
      <FilterBar subjects={[]} filters={baseFilters} onFiltersChange={onFiltersChange} />,
    );
    await userEvent.click(screen.getByRole("button", { name: /unread/i }));
    expect(onFiltersChange).toHaveBeenCalledWith({ ...baseFilters, unreadOnly: true });
  });
});
