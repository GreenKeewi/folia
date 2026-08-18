import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PrimaryButton } from "./primary-button";

describe("PrimaryButton", () => {
  it("renders a button by default with sage-gradient classes", () => {
    render(<PrimaryButton>New note</PrimaryButton>);
    const button = screen.getByRole("button", { name: "New note" });
    expect(button).toHaveClass("from-sage-600");
    expect(button).toHaveClass("to-sage-800");
  });

  it("renders as a link when as='a' with the given href", () => {
    render(
      <PrimaryButton as="a" href="/record">
        New note
      </PrimaryButton>,
    );
    const link = screen.getByRole("link", { name: "New note" });
    expect(link).toHaveAttribute("href", "/record");
    expect(link).toHaveClass("from-sage-600");
  });
});
