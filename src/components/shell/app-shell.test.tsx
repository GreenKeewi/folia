// src/components/shell/app-shell.test.tsx
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import { AppShell } from "./app-shell";

function matchMediaMock(matches: boolean) {
  return vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe("AppShell", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults the sidebar to collapsed on mobile viewports", () => {
    window.matchMedia = matchMediaMock(true);
    render(
      <AppShell userEmail="a@b.com">
        <p>Page content</p>
      </AppShell>,
    );
    expect(screen.getByLabelText(/expand sidebar/i)).toBeInTheDocument();
  });

  it("defaults the sidebar to expanded on desktop viewports", () => {
    window.matchMedia = matchMediaMock(false);
    render(
      <AppShell userEmail="a@b.com">
        <p>Page content</p>
      </AppShell>,
    );
    expect(screen.getByLabelText(/collapse sidebar/i)).toBeInTheDocument();
  });

  it("renders the sidebar and the page content", () => {
    render(
      <AppShell userEmail="a@b.com">
        <p>Page content</p>
      </AppShell>,
    );
    expect(screen.getByRole("button", { name: /new note/i })).toBeInTheDocument();
    expect(screen.getByText("Page content")).toBeInTheDocument();
  });

  it("applies the grain-gradient background wrapper", () => {
    const { container } = render(
      <AppShell userEmail="a@b.com">
        <p>Page content</p>
      </AppShell>,
    );
    expect(container.querySelector(".folia-grain-bg")).not.toBeNull();
  });
});
