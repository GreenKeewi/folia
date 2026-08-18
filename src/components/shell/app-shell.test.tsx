// src/components/shell/app-shell.test.tsx
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppShell } from "./app-shell";

const pushMock = vi.fn();
let searchParamsValue = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/notes",
  useSearchParams: () => searchParamsValue,
}));

describe("AppShell", () => {
  beforeEach(() => {
    pushMock.mockClear();
    searchParamsValue = new URLSearchParams();
  });

  it("renders the sidebar and the page content", () => {
    render(
      <AppShell userEmail="a@b.com" tags={[]}>
        <p>Page content</p>
      </AppShell>,
    );
    expect(screen.getByRole("link", { name: /new note/i })).toBeInTheDocument();
    expect(screen.getByText("Page content")).toBeInTheDocument();
  });

  it("applies the grain-gradient background wrapper", () => {
    const { container } = render(
      <AppShell userEmail="a@b.com" tags={[]}>
        <p>Page content</p>
      </AppShell>,
    );
    expect(container.querySelector(".folia-grain-bg")).not.toBeNull();
  });

  it("marks a chip selected when its label is present in the tags URL param", () => {
    searchParamsValue = new URLSearchParams("tags=biology");
    render(
      <AppShell userEmail="a@b.com" tags={[{ id: "biology", label: "biology" }]}>
        <p>Page content</p>
      </AppShell>,
    );
    expect(screen.getByRole("button", { name: "biology" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("navigates to /notes with the tag added to the URL when an unselected chip is clicked", async () => {
    render(
      <AppShell userEmail="a@b.com" tags={[{ id: "biology", label: "biology" }]}>
        <p>Page content</p>
      </AppShell>,
    );
    await userEvent.click(screen.getByRole("button", { name: "biology" }));
    expect(pushMock).toHaveBeenCalledWith("/notes?tags=biology");
  });

  it("navigates with the tag removed from the URL when a selected chip is clicked again", async () => {
    searchParamsValue = new URLSearchParams("tags=biology%2Cchemistry");
    render(
      <AppShell
        userEmail="a@b.com"
        tags={[
          { id: "biology", label: "biology" },
          { id: "chemistry", label: "chemistry" },
        ]}
      >
        <p>Page content</p>
      </AppShell>,
    );
    await userEvent.click(screen.getByRole("button", { name: "biology" }));
    expect(pushMock).toHaveBeenCalledWith("/notes?tags=chemistry");
  });

  it("drops the tags param entirely when the last selected tag is removed", async () => {
    searchParamsValue = new URLSearchParams("tags=biology");
    render(
      <AppShell userEmail="a@b.com" tags={[{ id: "biology", label: "biology" }]}>
        <p>Page content</p>
      </AppShell>,
    );
    await userEvent.click(screen.getByRole("button", { name: "biology" }));
    expect(pushMock).toHaveBeenCalledWith("/notes");
  });
});
