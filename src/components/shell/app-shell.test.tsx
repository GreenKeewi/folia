// src/components/shell/app-shell.test.tsx
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AppShell } from "./app-shell";

describe("AppShell", () => {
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
});
