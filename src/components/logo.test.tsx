import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Logo } from "./logo";

describe("Logo", () => {
  it("renders the wordmark by default, linking to /", () => {
    render(<Logo />);
    const link = screen.getByRole("link", { name: "Folia" });
    expect(link).toHaveAttribute("href", "/");
    expect(screen.getByText("Folia")).toBeInTheDocument();
  });

  it("links to a custom href", () => {
    render(<Logo href="/notes" />);
    expect(screen.getByRole("link", { name: "Folia" })).toHaveAttribute(
      "href",
      "/notes",
    );
  });

  it("hides the wordmark when iconOnly is set", () => {
    render(<Logo iconOnly />);
    expect(screen.queryByText("Folia")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Folia" })).toBeInTheDocument();
  });
});
