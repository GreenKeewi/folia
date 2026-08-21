import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useRecordingSession } from "./use-recording-session";
import {
  SttError,
  type SttHandlers,
  type SttProvider,
  type SttProviderName,
  type SttSession,
} from "@/lib/stt/types";
import type { AudioRecorder, RecorderOptions } from "@/lib/audio/recorder";
import type { FinalizedNote } from "@/lib/finalize/types";
import type { SaveNoteRequest } from "@/lib/notes/client";

interface FakeProvider extends SttProvider {
  emitError(error: SttError): void;
  emitFinal(text: string): void;
}

/** Mirrors src/lib/stt/fallback.test.ts's fakeProvider, minus the `sent` bookkeeping this suite doesn't need. */
function fakeProvider(name: SttProviderName, failWith?: SttError["kind"]): FakeProvider {
  let handlers: SttHandlers = {};

  return {
    name,
    start: vi.fn(async (h: SttHandlers): Promise<SttSession> => {
      if (failWith) {
        throw new SttError(name, failWith, `${name} refused the session`);
      }
      handlers = h;
      return {
        provider: name,
        sendAudio: async () => {},
        stop: async () => {},
      };
    }),
    emitError: (error) => handlers.onError?.(error),
    emitFinal: (text) => handlers.onFinal?.(text),
  };
}

function fakeRecorder(): {
  startRecorder: (options: RecorderOptions) => Promise<AudioRecorder>;
} {
  return {
    startRecorder: vi.fn(async (): Promise<AudioRecorder> => ({
      stop: async () => {},
      readLevels: () => [],
    })),
  };
}

const baseFinalizedNote: FinalizedNote = {
  title: "t",
  summary: "s",
  tags: [],
  subject: null,
  todos: [],
  educational: { isEducational: true, score: 1, signals: [], counterSignals: [] },
  studyGuide: null,
  flashcards: null,
  errors: [],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useRecordingSession STT failure recovery", () => {
  it("shows a transient info notice, without recording a lost segment, when a failover recovers", async () => {
    const primary = fakeProvider("speechmatics");
    const groqFree = fakeProvider("groq-free");
    const { startRecorder } = fakeRecorder();

    const { result } = renderHook(() =>
      useRecordingSession({
        providers: [primary, groqFree],
        startRecorder,
        requestFinalization: async () => baseFinalizedNote,
        requestSaveNote: async () => ({ noteId: "note-1", warnings: [] }),
      }),
    );

    await act(async () => {
      await result.current.start();
    });

    act(() => {
      primary.emitError(
        new SttError("speechmatics", "rate-limited", "hourly cap reached"),
      );
    });

    await waitFor(() =>
      expect(result.current.sttNotice).toEqual({
        severity: "info",
        message: "Switched transcription providers — nothing was lost.",
      }),
    );
    expect(result.current.lostSegments).toEqual([]);
  });

  it("records a lost segment and shows a standing warning when the whole chain is exhausted", async () => {
    const primary = fakeProvider("speechmatics");
    const { startRecorder } = fakeRecorder();

    const { result } = renderHook(() =>
      useRecordingSession({
        providers: [primary],
        startRecorder,
        requestFinalization: async () => baseFinalizedNote,
        requestSaveNote: async () => ({ noteId: "note-1", warnings: [] }),
      }),
    );

    await act(async () => {
      await result.current.start();
    });

    act(() => {
      primary.emitError(new SttError("speechmatics", "fatal", "unrecoverable"));
    });

    await waitFor(() =>
      expect(result.current.sttNotice).toEqual({
        severity: "warning",
        message:
          "We lost part of this recording just now — the rest is still being captured.",
      }),
    );

    expect(result.current.lostSegments).toHaveLength(1);
    expect(result.current.lostSegments[0]).toMatchObject({ start: 0, end: null });
  });

  it("carries lost segments through to the save payload", async () => {
    const primary = fakeProvider("speechmatics");
    const { startRecorder } = fakeRecorder();
    const requestSaveNote = vi.fn(async (_input: SaveNoteRequest) => ({
      noteId: "note-1",
      warnings: [] as string[],
    }));

    const { result } = renderHook(() =>
      useRecordingSession({
        providers: [primary],
        startRecorder,
        requestFinalization: async () => baseFinalizedNote,
        requestSaveNote,
      }),
    );

    await act(async () => {
      await result.current.start();
    });

    act(() => {
      primary.emitFinal("hello world");
    });
    await waitFor(() => expect(result.current.transcript.toLowerCase()).toContain("hello world"));

    act(() => {
      primary.emitError(new SttError("speechmatics", "fatal", "unrecoverable"));
    });

    await waitFor(() => expect(result.current.lostSegments).toHaveLength(1));

    await act(async () => {
      await result.current.stop();
    });

    await waitFor(() => expect(requestSaveNote).toHaveBeenCalled());
    const call = requestSaveNote.mock.calls[0][0];
    expect(call.lostSegments).toHaveLength(1);
    expect(call.lostSegments?.[0]).toMatchObject({ reason: expect.any(String) });
    expect(typeof call.lostSegments?.[0]?.end).toBe("number");
  });
});
