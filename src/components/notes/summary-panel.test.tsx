import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot } from "react-dom/client";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SummaryPanel } from "./summary-panel";
import type { SummaryMode, SummaryModeContent } from "@/lib/structure/summary";

/** A fetch that can be resolved/rejected by the test at will. */
function deferredFetch() {
  let resolve!: (value: { mode: SummaryMode; content: SummaryModeContent }) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<{ mode: SummaryMode; content: SummaryModeContent }>(
    (res, rej) => {
      resolve = res;
      reject = rej;
    },
  );
  const fn = vi.fn(() => promise);
  return { fn, resolve, reject };
}

function textContent(text: string): SummaryModeContent {
  return { text };
}

/** Polls `predicate` until true (or times out) outside act(). */
async function waitUntil(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("waitUntil timed out");
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
  }
}

describe("SummaryPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches and renders the default mode's summary", async () => {
    const fetcher = deferredFetch();
    render(
      <SummaryPanel
        noteId="note-1"
        defaultMode="detail"
        isRecording={false}
        liveSummary=""
        fetchNoteSummary={fetcher.fn}
      />,
    );

    expect(fetcher.fn).toHaveBeenCalledWith("note-1", "detail");
    fetcher.resolve({ mode: "detail", content: textContent("A detailed summary.") });

    await waitFor(() => {
      expect(screen.getByText("A detailed summary.")).toBeInTheDocument();
    });
  });

  it("does not show the previous mode's content while the new mode loads", async () => {
    const detail = deferredFetch();
    const short = deferredFetch();
    const fetcher = vi.fn((noteId: string, mode: SummaryMode) =>
      mode === "detail" ? detail.fn() : short.fn(),
    );

    render(
      <SummaryPanel
        noteId="note-1"
        defaultMode="detail"
        isRecording={false}
        liveSummary=""
        fetchNoteSummary={fetcher}
      />,
    );

    detail.resolve({ mode: "detail", content: textContent("A detailed summary.") });
    await waitFor(() => {
      expect(screen.getByText("A detailed summary.")).toBeInTheDocument();
    });

    // Switch to Short but leave its fetch pending.
    //
    // The frames between this click and the fetch effect running are exactly
    // where a stale-content bug lives. `user.click` (and every async RTL
    // util) flushes passive effects before yielding, which hides that
    // window — but `fireEvent.click` returns synchronously after the
    // discrete-event commit, before passive effects have run. So the
    // assertion below inspects precisely the committed frame the bug lives
    // in: the new mode selected, the fetch effect not yet started. Detail
    // and Short both render `content.text`, so without the provenance guard
    // the old mode's words would still be on screen here, mislabeled as the
    // Short summary.
    fireEvent.click(screen.getByRole("tab", { name: "Short" }));

    // The old mode's content must be gone in that first post-click commit.
    expect(screen.queryByText("A detailed summary.")).not.toBeInTheDocument();

    // Nothing stale is shown while the new mode is in flight.
    await waitFor(() => {
      expect(screen.getByRole("status")).toBeInTheDocument();
    });
    expect(screen.queryByText("A detailed summary.")).not.toBeInTheDocument();

    short.resolve({ mode: "short", content: textContent("Short version.") });

    await waitFor(() => {
      expect(screen.getByText("Short version.")).toBeInTheDocument();
    });
    expect(screen.queryByText("A detailed summary.")).not.toBeInTheDocument();
  });

  it("shows the fetch error and recovers on the next mode switch", async () => {
    const user = userEvent.setup();
    const detail = deferredFetch();
    const short = deferredFetch();
    const fetcher = vi.fn((noteId: string, mode: SummaryMode) =>
      mode === "detail" ? detail.fn() : short.fn(),
    );

    render(
      <SummaryPanel
        noteId="note-1"
        defaultMode="detail"
        isRecording={false}
        liveSummary=""
        fetchNoteSummary={fetcher}
      />,
    );

    detail.resolve({ mode: "detail", content: textContent("A detailed summary.") });
    await waitFor(() => {
      expect(screen.getByText("A detailed summary.")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("tab", { name: "Short" }));
    short.reject(new Error("Boom"));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Boom");
    });
    expect(screen.queryByText("A detailed summary.")).not.toBeInTheDocument();
  });

  it("shows the live summary instead while recording", async () => {
    const fetcher = vi.fn();
    render(
      <SummaryPanel
        noteId="note-1"
        defaultMode="detail"
        isRecording
        liveSummary="Live words so far."
        fetchNoteSummary={fetcher}
      />,
    );

    expect(screen.getByText("Live words so far.")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Study Guide" })).not.toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });

  // This test renders OUTSIDE act() on purpose. RTL's helpers wrap everything
  // in act(), which flushes passive effects before the test can observe the
  // DOM — hiding the very frame a real browser can paint between a mode-pill
  // click and the fetch effect starting. React 19 schedules passive effects
  // in a macrotask (MessageChannel), so a native synchronous click gives us
  // exactly that paintable-but-unflushed frame: commit done, effects pending.
  it("never paints the previous mode's summary between the click and the fetch effect", async () => {
    const detail = deferredFetch();
    const short = deferredFetch();
    const fetcher = vi.fn((noteId: string, mode: SummaryMode) =>
      mode === "detail" ? detail.fn() : short.fn(),
    );

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await new Promise<void>((resolve) => {
      root.render(
        <SummaryPanel
          noteId="note-1"
          defaultMode="detail"
          isRecording={false}
          liveSummary=""
          fetchNoteSummary={fetcher}
        />,
      );
      // Let the initial render + its passive effects run.
      setTimeout(resolve, 0);
    });

    detail.resolve({ mode: "detail", content: textContent("A detailed summary.") });
    // Outside act(), React schedules the state update through its own
    // scheduler — poll until it commits rather than assuming a fixed tick
    // count.
    await waitUntil(() => container.textContent.includes("A detailed summary."));
    expect(container.textContent).toContain("A detailed summary.");

    // Native synchronous click. The discrete update commits during the
    // microtask checkpoint — before any paint can happen — so we drain
    // microtasks to land exactly on the paintable frame this test is about:
    // the click's commit is in (Short pill selected, Detail's `content`
    // still in state), but the passive-effect macrotask (fetch +
    // setLoading) has not run yet. A browser can paint right here, between
    // the microtask queue draining and the MessageChannel macrotask firing.
    const shortTab = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Short"),
    )!;
    shortTab.click();
    await Promise.resolve();
    await Promise.resolve();

    // The Short pill is selected while the old Detail content must NOT be
    // on screen in this paintable frame.
    expect(shortTab.getAttribute("aria-selected")).toBe("true");
    expect(container.textContent).not.toContain("A detailed summary.");

    root.unmount();
    container.remove();
  });
});
