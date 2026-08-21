import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AppHeader } from "./app-header";

const usePathnameMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => usePathnameMock(),
}));

describe("AppHeader", () => {
  it("renders the Notes nav link and sign-out form", () => {
    usePathnameMock.mockReturnValue("/dashboard");
    render(<AppHeader />);

    const link = screen.getByRole("link", { name: "Notes" });
    expect(link).toHaveAttribute("href", "/notes");
    expect(screen.getByRole("button", { name: /sign out/i })).toBeInTheDocument();
  });

  it("marks the Notes link as current when on /notes", () => {
    usePathnameMock.mockReturnValue("/notes");
    render(<AppHeader />);

    expect(screen.getByRole("link", { name: "Notes" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("does not mark the Notes link as current on other paths", () => {
    usePathnameMock.mockReturnValue("/settings");
    render(<AppHeader />);

    expect(screen.getByRole("link", { name: "Notes" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("submits sign-out via POST to /auth/signout", () => {
    usePathnameMock.mockReturnValue("/notes");
    render(<AppHeader />);

    const form = screen.getByRole("button", { name: /sign out/i }).closest("form");
    expect(form).toHaveAttribute("action", "/auth/signout");
    expect(form).toHaveAttribute("method", "post");
  });
});
