import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NoteRecordingView } from "./note-recording-view";
import type { NoteDetail } from "@/lib/notes/types";
import type { AudioRecorder, RecorderOptions } from "@/lib/audio/recorder";
import type { SttHandlers, SttProvider } from "@/lib/stt";

const replace = vi.fn();
const requestDeleteNote = vi.fn(async (_noteId: string) => {});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/notes/note-1",
}));

vi.mock("@/components/record/blocks", () => ({
  StructuredBlockView: () => null,
}));

vi.mock("@/lib/notes/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/notes/client")>();
  return { ...actual, requestDeleteNote: (noteId: string) => requestDeleteNote(noteId) };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  requestDeleteNote.mockClear();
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

window.matchMedia = matchMediaMock(false);

const NOTE: NoteDetail = {
  id: "note-1",
  title: null,
  createdAt: "2026-08-19T00:00:00.000Z",
  updatedAt: "2026-08-19T00:00:00.000Z",
  durationSeconds: null,
  audioUrl: null,
  folderId: null,
  status: "draft",
  processingError: null,
  blocks: [],
};

function harness() {
  let sttHandlers: SttHandlers = {};
  const sendAudio = vi.fn(async () => {});
  const stopSession = vi.fn(async () => {});

  const provider: SttProvider = {
    name: "speechmatics",
    start: vi.fn(async (handlers: SttHandlers) => {
      sttHandlers = handlers;
      return { provider: "speechmatics" as const, sendAudio, stop: stopSession };
    }),
  };

  const stopRecorder = vi.fn(async () => {});
  const startRecorder = vi.fn(async (_options: RecorderOptions) => {
    return {
      stop: stopRecorder,
      readLevels: () => new Array(48).fill(0.4),
    } satisfies AudioRecorder;
  });

  const requestSaveNote = vi.fn(async () => ({ noteId: "note-1", warnings: [] }));
  const summarize = vi.fn(async () => "");

  return {
    sessionOptions: {
      providers: [provider],
      startRecorder,
      requestSaveNote,
      summarize,
      requestFinalization: vi.fn(async () => ({
        title: "A note",
        summary: "Summary",
        tags: [],
        subject: null,
        todos: [],
        educational: { isEducational: false, score: 0, signals: [], counterSignals: [] },
        studyGuide: null,
        flashcards: null,
        errors: [],
      })),
    },
    requestSaveNote,
    emitFinal: (text: string) => sttHandlers.onFinal?.(text),
  };
}

describe("NoteRecordingView", () => {
  it("renders the recording dock with a start control", () => {
    render(<NoteRecordingView note={NOTE} sessionOptions={harness().sessionOptions} />);

    expect(screen.getByTestId("recording-dock")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /start recording/i }),
    ).toBeInTheDocument();
  });

  it("starts and stops a session via the dock controls", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(<NoteRecordingView note={NOTE} sessionOptions={h.sessionOptions} />);

    await user.click(screen.getByRole("button", { name: /start recording/i }));
    expect(
      await screen.findByRole("button", { name: /stop recording/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /stop recording/i }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /start recording/i }),
      ).toBeInTheDocument(),
    );
  });

  it("saves to the existing note id and redirects to the plain note page once saved", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(<NoteRecordingView note={NOTE} sessionOptions={h.sessionOptions} />);

    await user.click(screen.getByRole("button", { name: /start recording/i }));
    h.emitFinal("This is a note about derivatives.");
    await user.click(screen.getByRole("button", { name: /stop recording/i }));

    await waitFor(() =>
      expect(h.requestSaveNote).toHaveBeenCalledWith(
        expect.objectContaining({ noteId: "note-1" }),
      ),
    );

    await screen.findByText(/saved to your notes/i);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/notes/note-1"), {
      timeout: 3000,
    });
  });

  it("deletes the draft note on unmount if it was never saved, after a debounce delay", () => {
    vi.useFakeTimers();
    try {
      const h = harness();
      const { unmount } = render(
        <NoteRecordingView note={NOTE} sessionOptions={h.sessionOptions} />,
      );

      unmount();

      // Not immediate: a Strict Mode remount would cancel it in this window.
      expect(requestDeleteNote).not.toHaveBeenCalled();

      vi.advanceTimersByTime(2000);

      expect(requestDeleteNote).toHaveBeenCalledWith("note-1");
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancels the pending delete if the same note remounts within the debounce window (Strict Mode)", () => {
    vi.useFakeTimers();
    try {
      const h = harness();
      const { unmount } = render(
        <NoteRecordingView note={NOTE} sessionOptions={h.sessionOptions} />,
      );
      unmount();

      // Remount with the same note id before the debounce fires — simulates
      // React Strict Mode's synchronous mount -> unmount -> remount.
      render(<NoteRecordingView note={NOTE} sessionOptions={h.sessionOptions} />);

      vi.advanceTimersByTime(2000);

      expect(requestDeleteNote).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not delete the note on unmount once it has been saved", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup();
      const h = harness();
      const { unmount } = render(
        <NoteRecordingView note={NOTE} sessionOptions={h.sessionOptions} />,
      );

      await user.click(screen.getByRole("button", { name: /start recording/i }));
      h.emitFinal("This is a note about derivatives.");
      await user.click(screen.getByRole("button", { name: /stop recording/i }));

      await screen.findByText(/saved to your notes/i);

      unmount();
      vi.advanceTimersByTime(2000);

      expect(requestDeleteNote).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders the transcript collapsed by default with a toggle, and defaults to the Transcript tab while recording", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(<NoteRecordingView note={NOTE} sessionOptions={h.sessionOptions} />);

    await user.click(screen.getByRole("button", { name: /start recording/i }));
    h.emitFinal("This is a note about derivatives.");

    const toggle = await screen.findByRole("button", { name: /show transcript/i });
    expect(screen.queryByText(/this is a note about derivatives/i)).not.toBeInTheDocument();

    await user.click(toggle);
    expect(await screen.findByText(/this is a note about derivatives/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /hide transcript/i }),
    ).toBeInTheDocument();

    // Transcript is the default tab while recording; Summary is present but not active.
    expect(screen.getByRole("tab", { name: "Transcript" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const summaryTab = screen.getByRole("tab", { name: "Summary" });
    expect(summaryTab).toHaveAttribute("aria-selected", "false");

    await user.click(summaryTab);
    expect(await screen.findByText(/live notes/i)).toBeInTheDocument();
  });
});
