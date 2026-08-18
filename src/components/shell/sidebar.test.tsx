import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Sidebar } from "./sidebar";

const TAGS = [
  { id: "t1", label: "Math" },
  { id: "t2", label: "Archived" },
];

describe("Sidebar", () => {
  it("renders New Note as a link to /record", () => {
    render(
      <Sidebar
        tags={TAGS}
        selectedTagIds={[]}
        onToggleTag={() => {}}
        search=""
        onSearchChange={() => {}}
        userEmail="a@b.com"
        collapsed={false}
        onToggleCollapsed={() => {}}
      />,
    );
    expect(screen.getByRole("link", { name: /new note/i })).toHaveAttribute(
      "href",
      "/record",
    );
  });

  it("renders a chip per tag and calls onToggleTag when clicked", async () => {
    const onToggleTag = vi.fn();
    render(
      <Sidebar
        tags={TAGS}
        selectedTagIds={[]}
        onToggleTag={onToggleTag}
        search=""
        onSearchChange={() => {}}
        userEmail="a@b.com"
        collapsed={false}
        onToggleCollapsed={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Archived" }));
    expect(onToggleTag).toHaveBeenCalledWith("t2");
  });

  it("links Settings to /settings and shows the user's email", () => {
    render(
      <Sidebar
        tags={[]}
        selectedTagIds={[]}
        onToggleTag={() => {}}
        search=""
        onSearchChange={() => {}}
        userEmail="a@b.com"
        collapsed={false}
        onToggleCollapsed={() => {}}
      />,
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
      <Sidebar
        tags={[]}
        selectedTagIds={[]}
        onToggleTag={() => {}}
        search=""
        onSearchChange={() => {}}
        userEmail="a@b.com"
        collapsed={false}
        onToggleCollapsed={onToggleCollapsed}
      />,
    );
    await userEvent.click(screen.getByLabelText(/collapse sidebar/i));
    expect(onToggleCollapsed).toHaveBeenCalledOnce();
  });

  it("keeps icon-only links accessible and hides expanded controls when collapsed", () => {
    render(
      <Sidebar
        tags={TAGS}
        selectedTagIds={[]}
        onToggleTag={() => {}}
        search=""
        onSearchChange={() => {}}
        userEmail="a@b.com"
        collapsed={true}
        onToggleCollapsed={() => {}}
      />,
    );
    expect(screen.getByRole("link", { name: /new note/i })).toHaveAttribute(
      "href",
      "/record",
    );
    expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.queryByLabelText("Search notes")).not.toBeInTheDocument();
  });
});
