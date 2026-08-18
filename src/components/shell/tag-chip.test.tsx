import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TagChip } from "./tag-chip";

describe("TagChip", () => {
  it("renders the label and reflects selected state via aria-pressed", () => {
    render(<TagChip label="Math" selected={false} onToggle={() => {}} />);
    const chip = screen.getByRole("button", { name: "Math" });
    expect(chip).toHaveAttribute("aria-pressed", "false");
  });

  it("calls onToggle when clicked", async () => {
    const onToggle = vi.fn();
    render(<TagChip label="Math" selected={false} onToggle={onToggle} />);
    await userEvent.click(screen.getByRole("button", { name: "Math" }));
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("shows dropdown content only when provided and expanded", async () => {
    render(
      <TagChip
        label="Date"
        selected={false}
        onToggle={() => {}}
        dropdown={<div>Last 7 days</div>}
      />,
    );
    expect(screen.queryByText("Last 7 days")).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Expand Date filter"));
    expect(screen.getByText("Last 7 days")).toBeInTheDocument();
  });
});
