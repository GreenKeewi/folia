import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Sidebar } from "./sidebar";

describe("Sidebar", () => {
  it("renders New Note as a link to /record", () => {
    render(
      <Sidebar userEmail="a@b.com" collapsed={false} onToggleCollapsed={() => {}} />,
    );
    expect(screen.getByRole("link", { name: /new note/i })).toHaveAttribute(
      "href",
      "/record",
    );
  });

  it("links Settings to /settings and shows the user's email", () => {
    render(
      <Sidebar userEmail="a@b.com" collapsed={false} onToggleCollapsed={() => {}} />,
    );
    expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByText("a@b.com")).toBeInTheDocument();
  });

  it("calls onToggleCollapsed when the collapse button is clicked", async () => {
    const onToggleCollapsed = vi.fn();
    render(
      <Sidebar userEmail="a@b.com" collapsed={false} onToggleCollapsed={onToggleCollapsed} />,
    );
    await userEvent.click(screen.getByLabelText(/collapse sidebar/i));
    expect(onToggleCollapsed).toHaveBeenCalledOnce();
  });

  it("keeps icon-only links accessible when collapsed", () => {
    render(
      <Sidebar userEmail="a@b.com" collapsed={true} onToggleCollapsed={() => {}} />,
    );
    expect(screen.getByRole("link", { name: /new note/i })).toHaveAttribute(
      "href",
      "/record",
    );
    expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute(
      "href",
      "/settings",
    );
  });
});
