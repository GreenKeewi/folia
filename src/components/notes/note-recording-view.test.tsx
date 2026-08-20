import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NoteRecordingView } from "./note-recording-view";
import type { NoteDetail } from "@/lib/notes/types";
import type { AudioRecorder, RecorderOptions } from "@/lib/audio/recorder";
import type { SttHandlers, SttProvider } from "@/lib/stt";

const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/notes/note-1",
}));

vi.mock("@/components/record/blocks", () => ({
  StructuredBlockView: () => null,
}));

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

window.matchMedia = matchMediaMock(false);

const NOTE: NoteDetail = {
  id: "note-1",
  title: null,
  createdAt: "2026-08-19T00:00:00.000Z",
  updatedAt: "2026-08-19T00:00:00.000Z",
  durationSeconds: null,
  audioUrl: null,
  folderId: null,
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

  return {
    sessionOptions: {
      providers: [provider],
      startRecorder,
      requestSaveNote,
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
});
