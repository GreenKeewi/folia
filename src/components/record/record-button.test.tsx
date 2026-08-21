import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RecordButton, RecordingTimer } from "./record-button";

describe("RecordButton", () => {
  it("shows the start label and calls onStart when idle", async () => {
    const onStart = vi.fn();
    const onStop = vi.fn();
    render(<RecordButton status="idle" onStart={onStart} onStop={onStop} />);

    const button = screen.getByRole("button", { name: "Start recording" });
    expect(button).not.toBeDisabled();
    await userEvent.click(button);

    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStop).not.toHaveBeenCalled();
  });

  it("shows the stop label and calls onStop when recording", async () => {
    const onStart = vi.fn();
    const onStop = vi.fn();
    render(<RecordButton status="recording" onStart={onStart} onStop={onStop} />);

    const button = screen.getByRole("button", { name: "Stop recording" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(button);

    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
  });

  it("disables the button and shows a busy spinner while starting/stopping", () => {
    const { rerender } = render(
      <RecordButton status="starting" onStart={vi.fn()} onStop={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: "Starting…" })).toBeDisabled();

    rerender(<RecordButton status="stopping" onStart={vi.fn()} onStop={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Stopping…" })).toBeDisabled();
  });

  it("applies compact sizing classes when size='compact'", () => {
    render(
      <RecordButton status="idle" onStart={vi.fn()} onStop={vi.fn()} size="compact" />,
    );
    expect(screen.getByRole("button")).toHaveClass("h-10", "w-10");
  });

  it("uses default sizing classes when size is omitted", () => {
    render(<RecordButton status="idle" onStart={vi.fn()} onStop={vi.fn()} />);
    expect(screen.getByRole("button")).toHaveClass("h-14", "w-14");
  });
});

describe("RecordingTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 0, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts at 00:00", () => {
    render(<RecordingTimer />);
    expect(screen.getByText("00:00")).toBeInTheDocument();
  });

  it("counts up every second", () => {
    render(<RecordingTimer />);

    act(() => {
      vi.advanceTimersByTime(65_000);
    });

    expect(screen.getByText("01:05")).toBeInTheDocument();
  });

  it("clears its interval on unmount", () => {
    const clearSpy = vi.spyOn(window, "clearInterval");
    const { unmount } = render(<RecordingTimer />);
    unmount();
    expect(clearSpy).toHaveBeenCalled();
  });
});
