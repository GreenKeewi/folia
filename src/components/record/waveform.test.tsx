import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Waveform } from "./waveform";

describe("Waveform", () => {
  it("renders 48 bars regardless of input length", () => {
    render(<Waveform levels={[0.5]} active />);
    expect(screen.getAllByTestId("waveform-bar")).toHaveLength(48);
  });

  it("keeps a stable bar count when levels already has 48 entries", () => {
    const levels = new Array(48).fill(0.3);
    render(<Waveform levels={levels} active />);
    expect(screen.getAllByTestId("waveform-bar")).toHaveLength(48);
  });

  it("handles an empty levels array without throwing", () => {
    render(<Waveform levels={[]} active={false} />);
    expect(screen.getAllByTestId("waveform-bar")).toHaveLength(48);
  });

  it("labels itself as idle when inactive and active when recording", () => {
    const { rerender } = render(<Waveform levels={[0.4]} active={false} />);
    expect(screen.getByRole("img", { name: "Audio input idle" })).toBeInTheDocument();

    rerender(<Waveform levels={[0.4]} active />);
    expect(screen.getByRole("img", { name: "Audio input level" })).toBeInTheDocument();
  });

  it("uses compact height class when size='compact'", () => {
    render(<Waveform levels={[0.4]} active size="compact" />);
    expect(screen.getByRole("img")).toHaveClass("h-6");
  });

  it("uses default height class when size is omitted", () => {
    render(<Waveform levels={[0.4]} active />);
    expect(screen.getByRole("img")).toHaveClass("h-16");
  });

  it("clamps bar heights to at least the minimum scale even at level 0", () => {
    render(<Waveform levels={new Array(48).fill(0)} active />);
    const bars = screen.getAllByTestId("waveform-bar");
    expect(bars[0]).toHaveStyle({ height: "6%" });
  });
});
