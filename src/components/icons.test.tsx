import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { IconLeaf, IconMic, IconTrash, IconPlay } from "./icons";

describe("icons", () => {
  it("renders IconLeaf as an svg with currentColor stroke", () => {
    const { container } = render(<IconLeaf />);
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute("stroke", "currentColor");
    expect(svg).toHaveAttribute("aria-hidden");
  });

  it("applies the passed className", () => {
    const { container } = render(<IconMic className="w-4 h-4" />);
    expect(container.querySelector("svg")).toHaveClass("w-4", "h-4");
  });

  it("renders IconTrash with the expected number of paths", () => {
    const { container } = render(<IconTrash />);
    expect(container.querySelectorAll("path").length).toBe(4);
  });

  it("renders IconPlay using fill instead of stroke", () => {
    const { container } = render(<IconPlay />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("fill", "currentColor");
  });
});
