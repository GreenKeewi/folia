import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { Reveal } from "./reveal";

describe("Reveal", () => {
  const originalIO = window.IntersectionObserver;
  let observe: ReturnType<typeof vi.fn>;
  let disconnect: ReturnType<typeof vi.fn>;
  let capturedCallback: IntersectionObserverCallback | null;

  beforeEach(() => {
    observe = vi.fn();
    disconnect = vi.fn();
    capturedCallback = null;
    class FakeIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        capturedCallback = cb;
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
    }
    window.IntersectionObserver =
      FakeIntersectionObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    window.IntersectionObserver = originalIO;
  });

  it("renders children", () => {
    render(<Reveal>Hello there</Reveal>);
    expect(screen.getByText("Hello there")).toBeInTheDocument();
  });

  it("starts hidden and observes the node when IntersectionObserver is available", () => {
    render(<Reveal>Content</Reveal>);
    expect(observe).toHaveBeenCalled();
    expect(screen.getByText("Content")).toHaveClass("opacity-0");
  });

  it("reveals with the rise animation once intersecting", () => {
    render(<Reveal>Content</Reveal>);

    act(() => {
      capturedCallback?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

    expect(screen.getByText("Content")).toHaveClass("folia-rise");
    expect(disconnect).toHaveBeenCalled();
  });

  it("falls back to shown immediately when IntersectionObserver is unavailable", () => {
    // @ts-expect-error simulate absence of the API
    delete window.IntersectionObserver;

    render(<Reveal>No JS fallback</Reveal>);
    expect(screen.getByText("No JS fallback")).toHaveClass("folia-rise");
  });

  it("merges a custom className", () => {
    render(<Reveal className="custom-class">Styled</Reveal>);
    expect(screen.getByText("Styled")).toHaveClass("custom-class");
  });
});
