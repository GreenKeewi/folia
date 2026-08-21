import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { LiveTranscriptSimulator } from "./live-transcript-simulator";

vi.mock("@/components/record/blocks", () => ({
  LatexBlock: ({ source }: { source: string }) => <div data-testid="latex-block">{source}</div>,
  MermaidRender: ({ source }: { source: string }) => <div data-testid="mermaid-render">{source}</div>,
  ChartRender: () => <div data-testid="chart-render" />,
}));

describe("LiveTranscriptSimulator", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the idle prompt before playback starts", () => {
    render(<LiveTranscriptSimulator />);
    expect(
      screen.getByText(/click play simulation to see folia transcribe/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /play simulation/i })).toBeInTheDocument();
  });

  it("starts playback, updating the transcript and swapping to a pause button", () => {
    render(<LiveTranscriptSimulator />);

    fireEvent.click(screen.getByRole("button", { name: /play simulation/i }));
    expect(screen.getByRole("button", { name: /pause/i })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1200);
    });

    expect(
      screen.getAllByText(/so if we take the derivative/i).length,
    ).toBeGreaterThan(0);
  });

  it("reveals structured blocks as elapsed time passes thresholds", () => {
    render(<LiveTranscriptSimulator />);

    fireEvent.click(screen.getByRole("button", { name: /play simulation/i }));
    act(() => {
      vi.advanceTimersByTime(4200);
    });

    expect(screen.getByText("Transcript block")).toBeInTheDocument();
    expect(screen.getByText("Math formulae")).toBeInTheDocument();
    expect(screen.getByTestId("latex-block")).toBeInTheDocument();
  });

  it("resets state back to idle when Reset is clicked", () => {
    render(<LiveTranscriptSimulator />);

    fireEvent.click(screen.getByRole("button", { name: /play simulation/i }));
    act(() => {
      vi.advanceTimersByTime(1200);
    });

    fireEvent.click(screen.getByRole("button", { name: /reset/i }));

    expect(screen.getByRole("button", { name: /play simulation/i })).toBeInTheDocument();
    expect(
      screen.getByText(/click play simulation to see folia transcribe/i),
    ).toBeInTheDocument();
  });

  it("reveals a flashcard's answer when clicked", () => {
    render(<LiveTranscriptSimulator />);

    fireEvent.click(screen.getByRole("button", { name: /play simulation/i }));
    act(() => {
      vi.advanceTimersByTime(19200);
    });

    const front = screen.getByText("What is velocity?");
    const card = front.closest("div.cursor-pointer") as HTMLElement;
    fireEvent.click(card);

    expect(
      screen.getByText("The rate of change of position with respect to time."),
    ).toBeInTheDocument();
  });
});
