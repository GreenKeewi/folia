import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RecordingDock } from "./recording-dock";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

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

describe("RecordingDock", () => {
  it("renders the record button and waveform", () => {
    window.matchMedia = matchMediaMock(false);
    render(
      <RecordingDock
        status="idle"
        levels={new Array(48).fill(0)}
        onStart={vi.fn()}
        onStop={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: /start recording/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId("waveform-bar")).toHaveLength(48);
  });

  it("calls onStart when idle and clicked", async () => {
    window.matchMedia = matchMediaMock(false);
    const user = userEvent.setup();
    const onStart = vi.fn();
    render(
      <RecordingDock
        status="idle"
        levels={new Array(48).fill(0)}
        onStart={onStart}
        onStop={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /start recording/i }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("calls onStop when recording and clicked", async () => {
    window.matchMedia = matchMediaMock(false);
    const user = userEvent.setup();
    const onStop = vi.fn();
    render(
      <RecordingDock
        status="recording"
        levels={new Array(48).fill(0.5)}
        onStart={vi.fn()}
        onStop={onStop}
      />,
    );

    await user.click(screen.getByRole("button", { name: /stop recording/i }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("is draggable above the mobile breakpoint", () => {
    window.matchMedia = matchMediaMock(false);
    render(
      <RecordingDock
        status="idle"
        levels={new Array(48).fill(0)}
        onStart={vi.fn()}
        onStop={vi.fn()}
      />,
    );

    expect(screen.getByTestId("recording-dock")).toHaveAttribute(
      "data-draggable",
      "true",
    );
  });

  it("renders as a non-draggable fixed bar below the mobile breakpoint", () => {
    window.matchMedia = matchMediaMock(true);
    render(
      <RecordingDock
        status="idle"
        levels={new Array(48).fill(0)}
        onStart={vi.fn()}
        onStop={vi.fn()}
      />,
    );

    expect(screen.getByTestId("recording-dock")).toHaveAttribute(
      "data-draggable",
      "false",
    );
  });
});
