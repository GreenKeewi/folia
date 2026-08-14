"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  startRecorder as defaultStartRecorder,
  WAVEFORM_BARS,
  type AudioRecorder,
  type RecorderOptions,
} from "@/lib/audio/recorder";
import {
  defaultSttProviders,
  startSttSession,
  type SttProvider,
  type SttProviderName,
  type SttSession,
} from "@/lib/stt";
import { detectChart, detectLatex, detectMermaid } from "@/lib/structure/detectors";
import { appendSegment, cleanTranscript } from "@/lib/structure/transcript";
import {
  createSummaryScheduler,
  type Summarize,
} from "@/lib/structure/summary";
import { detectTodos } from "@/lib/structure/todos";
import type { StructuredBlock, TodoItem } from "./types";

export type RecordingStatus = "idle" | "starting" | "recording" | "stopping";

export interface RecordingSessionOptions {
  providers?: SttProvider[];
  startRecorder?: (options: RecorderOptions) => Promise<AudioRecorder>;
  summarize?: Summarize;
  summaryDebounceMs?: number;
}

export interface RecordingSession {
  status: RecordingStatus;
  transcript: string;
  /** Interim text for the utterance in progress; not yet part of the transcript. */
  partial: string;
  todos: TodoItem[];
  blocks: StructuredBlock[];
  summary: string;
  levels: number[];
  provider: SttProviderName | null;
  error: string | null;
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

const LEVEL_POLL_MS = 80;

export function useRecordingSession(
  options: RecordingSessionOptions = {},
): RecordingSession {
  const [status, setStatus] = useState<RecordingStatus>("idle");
  const [transcript, setTranscript] = useState("");
  const [partial, setPartial] = useState("");
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [blocks, setBlocks] = useState<StructuredBlock[]>([]);
  const [summary, setSummary] = useState("");
  const [levels, setLevels] = useState<number[]>(() =>
    new Array(WAVEFORM_BARS).fill(0),
  );
  const [provider, setProvider] = useState<SttProviderName | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<AudioRecorder | null>(null);
  const sessionRef = useRef<SttSession | null>(null);
  const transcriptRef = useRef("");
  const nextId = useRef(0);

  // Kept in a ref so `start` stays referentially stable across renders; synced
  // in an effect rather than during render, which runs before any click.
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const summaryRef = useRef<ReturnType<typeof createSummaryScheduler> | null>(
    null,
  );

  useEffect(() => {
    return () => {
      summaryRef.current?.dispose();
      void recorderRef.current?.stop();
      void sessionRef.current?.stop();
    };
  }, []);

  /** Runs the structuring passes over one settled utterance. */
  const ingestFinal = useCallback((segment: string) => {
    const cleaned = cleanTranscript(segment);
    if (!cleaned) return;

    setPartial("");
    transcriptRef.current = appendSegment(transcriptRef.current, segment);
    setTranscript(transcriptRef.current);
    summaryRef.current?.push(transcriptRef.current);

    const detected = detectTodos(cleaned);
    if (detected.length > 0) {
      setTodos((current) => [
        ...current,
        ...detected.map((todo) => ({
          id: `todo-${nextId.current++}`,
          text: todo.text,
          trigger: todo.trigger,
          done: false,
        })),
      ]);
    }

    const block = detectBlock(cleaned, () => `block-${nextId.current++}`);
    if (block) setBlocks((current) => [...current, block]);
  }, []);

  const start = useCallback(async () => {
    if (recorderRef.current) return;

    setStatus("starting");
    setError(null);

    const {
      providers = defaultSttProviders(),
      startRecorder = defaultStartRecorder,
      summarize,
      summaryDebounceMs,
    } = optionsRef.current;

    summaryRef.current = createSummaryScheduler({
      summarize,
      debounceMs: summaryDebounceMs,
      onSummary: setSummary,
      onError: () => setError("Could not refresh the summary."),
    });

    try {
      const session = await startSttSession(providers, {
        onPartial: (text) => setPartial(text),
        onFinal: ingestFinal,
        onProviderChange: setProvider,
        onError: (sttError) => {
          if (!sttError.isRecoverable) setError(sttError.message);
        },
      });
      sessionRef.current = session;

      recorderRef.current = await startRecorder({
        onChunk: (chunk) => {
          void session.sendAudio(chunk).catch(() => {
            setError("Transcription is temporarily unavailable.");
          });
        },
        onError: () => setError("Recording stopped unexpectedly."),
      });

      setStatus("recording");
    } catch (startError) {
      summaryRef.current?.dispose();
      summaryRef.current = null;
      await sessionRef.current?.stop();
      sessionRef.current = null;
      recorderRef.current = null;
      setStatus("idle");
      setError(messageFor(startError));
    }
  }, [ingestFinal]);

  const stop = useCallback(async () => {
    if (!recorderRef.current && !sessionRef.current) return;

    setStatus("stopping");
    const recorder = recorderRef.current;
    const session = sessionRef.current;
    recorderRef.current = null;
    sessionRef.current = null;

    await recorder?.stop();
    await session?.stop();
    // Final pass so the summary reflects everything that was said.
    await summaryRef.current?.flush();
    summaryRef.current?.dispose();
    summaryRef.current = null;

    setPartial("");
    setStatus("idle");
  }, []);

  useEffect(() => {
    if (status !== "recording") return;

    const interval = setInterval(() => {
      const next = recorderRef.current?.readLevels();
      if (next) setLevels(next);
    }, LEVEL_POLL_MS);

    return () => clearInterval(interval);
  }, [status]);

  return {
    status,
    transcript,
    partial,
    todos,
    blocks,
    summary,
    levels,
    provider,
    error,
    start,
    stop,
  };
}

/** One block per utterance: math wins over diagrams, diagrams over charts. */
function detectBlock(
  text: string,
  makeId: () => string,
): StructuredBlock | null {
  const latex = detectLatex(text);
  if (latex) return { id: makeId(), kind: "latex", source: latex };

  const mermaid = detectMermaid(text);
  if (mermaid) return { id: makeId(), kind: "mermaid", source: mermaid };

  const chart = detectChart(text);
  if (chart) {
    return {
      id: makeId(),
      kind: "chart",
      title: chart.title,
      points: chart.points,
    };
  }

  return null;
}

function messageFor(error: unknown): string {
  if (error instanceof Error && /permission|denied|NotAllowed/i.test(error.message)) {
    return "Microphone access is needed to record.";
  }
  return "Could not start recording. Please try again.";
}
