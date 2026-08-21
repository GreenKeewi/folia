import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LandingPage } from "./landing-page";

vi.mock("@/components/waitlist-form", () => ({
  WaitlistForm: () => <div data-testid="waitlist-form" />,
}));

vi.mock("@/components/live-transcript-simulator", () => ({
  LiveTranscriptSimulator: () => <div data-testid="live-transcript-simulator" />,
}));

vi.mock("@/components/record/blocks", () => ({
  LatexBlock: ({ source }: { source: string }) => <div data-testid="latex-block">{source}</div>,
  MermaidRender: ({ source }: { source: string }) => <div data-testid="mermaid-render">{source}</div>,
  ChartRender: () => <div data-testid="chart-render" />,
}));

describe("LandingPage", () => {
  it("renders the hero heading and two waitlist forms", () => {
    render(<LandingPage />);

    expect(
      screen.getByRole("heading", { name: /you talk\. folia writes\. in real-time\./i }),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId("waitlist-form")).toHaveLength(2);
    expect(screen.getByTestId("live-transcript-simulator")).toBeInTheDocument();
  });

  it("defaults to the Class & Lecture use case", () => {
    render(<LandingPage />);
    expect(screen.getByText("Lectures & Academic Classes")).toBeInTheDocument();
  });

  it("switches use case content when a different tab is selected", async () => {
    const user = userEvent.setup();
    render(<LandingPage />);

    await user.click(screen.getByRole("button", { name: /office meeting/i }));
    expect(screen.getByText("Office Meetings & Standups")).toBeInTheDocument();
    expect(screen.queryByText("Lectures & Academic Classes")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /personal note/i }));
    expect(screen.getByText("Personal Journal & Brainstorms")).toBeInTheDocument();
  });

  it("expands and collapses an FAQ item when clicked", async () => {
    const user = userEvent.setup();
    render(<LandingPage />);

    const question = screen.getByRole("button", { name: /is folia really free\?/i });
    const answerText = /live transcription, block structuring/i;

    const collapsible = screen.getByText(answerText).parentElement;
    expect(collapsible).toHaveClass("max-h-0");

    await user.click(question);
    expect(collapsible).toHaveClass("max-h-52");

    await user.click(question);
    expect(collapsible).toHaveClass("max-h-0");
  });

  it("renders the footer with the current year", () => {
    render(<LandingPage />);
    const year = new Date().getFullYear().toString();
    expect(screen.getByText(new RegExp(year))).toBeInTheDocument();
  });
});
