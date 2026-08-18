import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RecordScreen } from "./record-screen";
import type { AudioRecorder, RecorderOptions } from "@/lib/audio/recorder";
import type { SttHandlers, SttProvider } from "@/lib/stt";

// Rendering libraries are exercised by their own detection tests; here they are
// stubbed so the screen's composition is what's under test.
vi.mock("./blocks", () => ({
  StructuredBlockView: ({ block }: { block: { kind: string } }) => (
    <div data-testid={`block-${block.kind}`} />
  ),
}));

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

  let recorderOptions: RecorderOptions | null = null;
  const stopRecorder = vi.fn(async () => {});
  const startRecorder = vi.fn(async (options: RecorderOptions) => {
    recorderOptions = options;
    return {
      stop: stopRecorder,
      readLevels: () => new Array(48).fill(0.4),
    } satisfies AudioRecorder;
  });

  return {
    props: {
      providers: [provider],
      startRecorder,
      requestSaveNote: vi.fn(async () => ({ noteId: "note-1", warnings: [] })),
    },
    provider,
    sendAudio,
    stopSession,
    stopRecorder,
    emitFinal: (text: string) => sttHandlers.onFinal?.(text),
    emitPartial: (text: string) => sttHandlers.onPartial?.(text),
    emitChunk: (chunk: Blob) => recorderOptions?.onChunk(chunk),
  };
}

const startRecording = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: /start recording/i }));
  await screen.findByRole("button", { name: /stop recording/i });
};

describe("RecordScreen", () => {
  it("renders the idle state with a prompt and a record button", () => {
    render(<RecordScreen {...harness().props} />);

    expect(
      screen.getByRole("button", { name: /start recording/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/press record and start talking/i)).toBeInTheDocument();
    expect(screen.getAllByTestId("waveform-bar")).toHaveLength(48);
  });

  it("transitions to the recording state when the record button is clicked", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(<RecordScreen {...h.props} />);

    await startRecording(user);

    expect(h.provider.start).toHaveBeenCalledTimes(1);
    expect(h.props.startRecorder).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: /stop recording/i }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("forwards recorded audio chunks to the STT session", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(<RecordScreen {...h.props} />);
    await startRecording(user);

    const chunk = new Blob(["audio"], { type: "audio/webm" });
    h.emitChunk(chunk);

    await waitFor(() => expect(h.sendAudio).toHaveBeenCalledWith(chunk));
  });

  it("renders finalised transcript text, cleaned up", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(<RecordScreen {...h.props} />);
    await startRecording(user);

    h.emitFinal("hello there this is a note");

    // No terminal punctuation yet: it's added once when recording stops
    // (see finalizeTranscript), not per settled chunk — otherwise a
    // sentence split across chunk boundaries gets spurious periods stuck
    // in the middle of it.
    expect(
      await screen.findByText(/Hello there this is a note$/),
    ).toBeInTheDocument();
  });

  it("shows interim partial text distinctly from the settled transcript", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(<RecordScreen {...h.props} />);
    await startRecording(user);

    h.emitPartial("still speaking");

    expect(await screen.findByTestId("partial-transcript")).toHaveTextContent(
      "still speaking",
    );
  });

  it("extracts a to-do from speech and lists it", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(<RecordScreen {...h.props} />);
    await startRecording(user);

    h.emitFinal("I need to call the dentist");

    expect(await screen.findByText("Call the dentist")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /to-dos/i }),
    ).toBeInTheDocument();
  });

  it.each([
    ["latex", "$x^2 + y^2 = z^2$"],
    ["mermaid", "Draft -> Review -> Publish"],
    ["chart", "marketing: 40, sales: 55"],
  ])("renders a %s block when detected in speech", async (kind, utterance) => {
    const user = userEvent.setup();
    const h = harness();
    render(<RecordScreen {...h.props} />);
    await startRecording(user);

    h.emitFinal(utterance);

    expect(await screen.findByTestId(`block-${kind}`)).toBeInTheDocument();
  });

  it("shows the debounced summary once it is generated", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(
      <RecordScreen
        {...h.props}
        summaryDebounceMs={0}
        summarize={async () => "A short recap."}
      />,
    );
    await startRecording(user);

    h.emitFinal(
      "we talked about the roadmap and the hiring plan and the budget for next quarter which is going to be tight but manageable overall if we plan carefully",
    );

    expect(await screen.findByText("A short recap.")).toBeInTheDocument();
  });

  it("ends the session and returns to idle when stop is clicked", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(<RecordScreen {...h.props} />);
    await startRecording(user);

    await user.click(screen.getByRole("button", { name: /stop recording/i }));

    await waitFor(() => {
      expect(h.stopRecorder).toHaveBeenCalled();
      expect(h.stopSession).toHaveBeenCalled();
    });
    expect(
      await screen.findByRole("button", { name: /start recording/i }),
    ).toBeInTheDocument();
  });

  it("keeps the transcript on screen after the session ends", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(<RecordScreen {...h.props} />);
    await startRecording(user);
    h.emitFinal("keep this note");
    await screen.findByText(/Keep this note$/);

    await user.click(screen.getByRole("button", { name: /stop recording/i }));

    expect(await screen.findByText(/Keep this note\./)).toBeInTheDocument();
  });

  it("surfaces an error when no provider can start a session", async () => {
    const user = userEvent.setup();
    const failing: SttProvider = {
      name: "speechmatics",
      start: vi.fn(async () => {
        throw new Error("all providers exhausted");
      }),
    };
    render(<RecordScreen providers={[failing]} startRecorder={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /start recording/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /could not start recording/i,
    );
  });

  it("reports a denied microphone permission in plain language", async () => {
    const user = userEvent.setup();
    const h = harness();
    render(
      <RecordScreen
        {...h.props}
        startRecorder={vi.fn(async () => {
          throw new Error("NotAllowedError: permission denied");
        })}
      />,
    );

    await user.click(screen.getByRole("button", { name: /start recording/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /microphone access is needed/i,
    );
  });

  describe("finalization", () => {
    const NOTE = {
      title: "The derivative",
      summary: "A derivative is the instantaneous rate of change.",
      tags: ["derivative", "slope"],
      todos: [{ text: "Review the tangent line", done: false, mergedFrom: [] }],
      educational: {
        isEducational: true,
        score: 4,
        signals: ["definition"],
        counterSignals: [],
      },
      studyGuide: {
        sections: [{ heading: "Key concepts", points: ["Slope of a tangent."] }],
      },
      flashcards: [{ front: "What is a derivative?", back: "A rate of change." }],
      errors: [],
    };

    const recordThenStop = async (
      user: ReturnType<typeof userEvent.setup>,
      h: ReturnType<typeof harness>,
    ) => {
      await startRecording(user);
      h.emitFinal("A derivative is defined as a rate of change.");
      await user.click(screen.getByRole("button", { name: /stop recording/i }));
    };

    it("renders the finalized artifacts after the recording stops", async () => {
      const user = userEvent.setup();
      const h = harness();
      render(
        <RecordScreen
          {...h.props}
          requestFinalization={vi.fn(async () => NOTE)}
        />,
      );

      await recordThenStop(user, h);

      expect(
        await screen.findByRole("heading", { name: /finished note/i }),
      ).toBeInTheDocument();
      expect(screen.getByText("The derivative")).toBeInTheDocument();
      expect(screen.getByText("derivative")).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: /study guide/i }),
      ).toBeInTheDocument();
      expect(screen.getByText("What is a derivative?")).toBeInTheDocument();
    });

    it("omits the study guide and flashcards for non-educational content", async () => {
      const user = userEvent.setup();
      const h = harness();
      render(
        <RecordScreen
          {...h.props}
          requestFinalization={vi.fn(async () => ({
            ...NOTE,
            educational: {
              isEducational: false,
              score: 0,
              signals: [],
              counterSignals: ["journal"],
            },
            studyGuide: null,
            flashcards: null,
          }))}
        />,
      );

      await recordThenStop(user, h);

      await screen.findByRole("heading", { name: /finished note/i });
      expect(
        screen.queryByRole("heading", { name: /study guide/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: /flashcards/i }),
      ).not.toBeInTheDocument();
    });

    it("surfaces a finalization failure with a retry that recovers", async () => {
      const user = userEvent.setup();
      const h = harness();
      const requestFinalization = vi
        .fn<() => Promise<typeof NOTE>>()
        .mockRejectedValueOnce(new Error("Folia is having a moment."))
        .mockResolvedValueOnce(NOTE);

      render(<RecordScreen {...h.props} requestFinalization={requestFinalization} />);

      await recordThenStop(user, h);

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(/folia is having a moment/i);

      await user.click(screen.getByRole("button", { name: /try again/i }));

      expect(
        await screen.findByRole("heading", { name: /finished note/i }),
      ).toBeInTheDocument();
    });

    it("names the artifacts that failed while still showing the rest", async () => {
      const user = userEvent.setup();
      const h = harness();
      render(
        <RecordScreen
          {...h.props}
          requestFinalization={vi.fn(async () => ({
            ...NOTE,
            flashcards: null,
            errors: [{ artifact: "flashcards" as const, message: "Timed out." }],
          }))}
        />,
      );

      await recordThenStop(user, h);

      expect(await screen.findByRole("alert")).toHaveTextContent(
        /the flashcards/i,
      );
      expect(screen.getByText("The derivative")).toBeInTheDocument();
    });
  });

  describe("persistence", () => {
    const NOTE = {
      title: "The derivative",
      summary: "A derivative is the instantaneous rate of change.",
      tags: ["derivative"],
      todos: [],
      educational: {
        isEducational: false,
        score: 0,
        signals: [],
        counterSignals: [],
      },
      studyGuide: null,
      flashcards: null,
      errors: [],
    };

    const recordThenStop = async (
      user: ReturnType<typeof userEvent.setup>,
      h: ReturnType<typeof harness>,
    ) => {
      await startRecording(user);
      // A chunk makes stop() assemble the recording and kick off the upload.
      h.emitChunk(new Blob(["audio-bytes"], { type: "audio/webm" }));
      h.emitFinal("A derivative is defined as a rate of change.");
      await user.click(screen.getByRole("button", { name: /stop recording/i }));
    };

    it("saves the storage path from the uploader, not a signed URL", async () => {
      const user = userEvent.setup();
      const h = harness();
      const requestSaveNote = vi.fn(async () => ({
        noteId: "note-1",
        warnings: [],
      }));
      const uploadRecordingAudio = vi.fn(async () => ({
        path: "user-1/abc.webm",
      }));

      render(
        <RecordScreen
          {...h.props}
          requestSaveNote={requestSaveNote}
          uploadRecordingAudio={uploadRecordingAudio}
          requestFinalization={vi.fn(async () => NOTE)}
        />,
      );

      await recordThenStop(user, h);

      await screen.findByText(/Saved to your notes/i);
      expect(uploadRecordingAudio).toHaveBeenCalledTimes(1);
      expect(requestSaveNote).toHaveBeenCalledWith(
        expect.objectContaining({ audioUrl: "user-1/abc.webm" }),
      );
    });

    it("warns when the recording was too large to save audio for", async () => {
      const user = userEvent.setup();
      const h = harness();
      const requestSaveNote = vi.fn(async () => ({
        noteId: "note-1",
        warnings: [],
      }));
      const uploadRecordingAudio = vi.fn(async () => ({
        skipped: "too-large" as const,
      }));

      render(
        <RecordScreen
          {...h.props}
          requestSaveNote={requestSaveNote}
          uploadRecordingAudio={uploadRecordingAudio}
          requestFinalization={vi.fn(async () => NOTE)}
        />,
      );

      await recordThenStop(user, h);

      expect(await screen.findByText(/Some parts didn't fully save/i));
      expect(requestSaveNote).toHaveBeenCalledWith(
        expect.objectContaining({ audioUrl: null }),
      );
    });
  });
});
