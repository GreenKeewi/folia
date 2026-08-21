import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import type { NoteDetail } from "@/lib/notes/types";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => "/notes/note-1",
}));

const requestNoteStatus = vi.fn();
vi.mock("@/lib/notes/client", () => ({
  requestNoteStatus: (...args: unknown[]) => requestNoteStatus(...args),
  requestDeleteNote: vi.fn(),
  requestRetryProcessing: vi.fn(),
}));

import { NoteUploadView } from "./note-upload-view";

function note(overrides: Partial<NoteDetail> = {}): NoteDetail {
  return {
    id: "note-1",
    title: "Lecture 4",
    createdAt: "2026-08-20T00:00:00.000Z",
    updatedAt: "2026-08-20T00:00:00.000Z",
    durationSeconds: null,
    audioUrl: null,
    folderId: null,
    blocks: [],
    status: "processing",
    processingError: null,
    ...overrides,
  };
}

describe("NoteUploadView", () => {
  it("shows an ETA derived from the note's known duration", () => {
    render(<NoteUploadView note={note({ durationSeconds: 960 })} />);

    expect(screen.getByText(/usually takes/i)).toBeInTheDocument();
  });

  it("falls back to a generic message when duration is unknown", () => {
    render(<NoteUploadView note={note({ durationSeconds: null })} />);

    expect(screen.getByText(/can take a little while/i)).toBeInTheDocument();
    expect(screen.queryByText(/usually takes/i)).not.toBeInTheDocument();
  });

  it("tells the user it's safe to navigate away or close the tab", () => {
    render(<NoteUploadView note={note()} />);

    expect(
      screen.getByText(/fills in automatically in the background/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "/notes" })).toHaveAttribute("href", "/notes");
  });

  it("shows the failed state with retry/delete instead of the ETA copy when processing failed", () => {
    render(
      <NoteUploadView
        note={note({ status: "failed", processingError: "Transcription timed out." })}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Transcription timed out.");
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByText(/usually takes|can take a little while/i)).not.toBeInTheDocument();
  });

  it("offers an escape hatch (delete, no retry) if still processing well past the expected time", () => {
    vi.useFakeTimers();
    try {
      render(<NoteUploadView note={note()} />);

      // Still processing normally before the stall threshold.
      act(() => {
        vi.advanceTimersByTime(60 * 1000);
      });
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();

      // Past the 5-minute stall threshold with no status change.
      act(() => {
        vi.advanceTimersByTime(5 * 60 * 1000);
      });
      expect(screen.getByRole("alert")).toHaveTextContent(/taking much longer than expected/i);
      // Retry isn't valid server-side for a still-"processing" note (only
      // "failed" notes can be retried) — only delete should be offered.
      expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /delete note/i })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
