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
  type SttDegradationEvent,
  type SttProvider,
  type SttProviderName,
  type SttSession,
} from "@/lib/stt";
import type { LostSegment } from "@/lib/notes/types";
import { detectChart, detectLatex, detectMermaid } from "@/lib/structure/detectors";
import {
  appendSegment,
  cleanTranscript,
  finalizeTranscript,
} from "@/lib/structure/transcript";
import {
  createSummaryScheduler,
  type Summarize,
} from "@/lib/structure/summary";
import { detectTodos } from "@/lib/structure/todos";
import {
  requestFinalization as defaultRequestFinalization,
  type RequestFinalization,
} from "@/lib/finalize/client";
import type { FinalizedNote } from "@/lib/finalize/types";
import {
  requestSaveNote as defaultRequestSaveNote,
  type RequestSaveNote,
} from "@/lib/notes/client";
import {
  uploadRecordingAudio as defaultUploadRecordingAudio,
  type UploadRecordingAudio,
} from "@/lib/audio/upload";
import type { StructuredBlock, TodoItem } from "./types";

export type RecordingStatus = "idle" | "starting" | "recording" | "stopping";

export type FinalizeStatus = "idle" | "running" | "done" | "error";

export type SaveStatus = "idle" | "saving" | "done" | "error";

/** A transient (recovered) or standing (lost) STT degradation notice for the live UI. */
export interface SttNotice {
  severity: "info" | "warning";
  message: string;
}

/** How long a "we switched providers, nothing was lost" notice stays up before clearing itself. */
const TRANSIENT_STT_NOTICE_MS = 6000;

export interface RecordingSessionOptions {
  providers?: SttProvider[];
  startRecorder?: (options: RecorderOptions) => Promise<AudioRecorder>;
  summarize?: Summarize;
  summaryDebounceMs?: number;
  /** Injectable so tests and future callers can swap the finalization transport. */
  requestFinalization?: RequestFinalization;
  /** Injectable so tests and future callers can swap the save transport. */
  requestSaveNote?: RequestSaveNote;
  /** Injectable so tests and future callers can swap the audio upload transport. */
  uploadRecordingAudio?: UploadRecordingAudio;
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
  /** Non-blocking signal about STT quality during recording; null when nothing to report. */
  sttNotice: SttNotice | null;
  /** Windows of the recording where transcription was genuinely lost, in recording-elapsed seconds. */
  lostSegments: LostSegment[];
  /** Progress of the post-recording finalization pass. */
  finalizeStatus: FinalizeStatus;
  finalizedNote: FinalizedNote | null;
  finalizeError: string | null;
  /** Progress of persisting the finalized note to Supabase. */
  saveStatus: SaveStatus;
  savedNoteId: string | null;
  saveError: string | null;
  saveWarnings: string[];
  /** True from the 55-minute mark until recording stops — a temporary 1-hour-per-note limit. */
  capWarning: boolean;
  /** Set when the 60-minute cap auto-stopped the recording; cleared on the next start(). */
  autoStoppedReason: string | null;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  /** Re-runs the finalization pass after a failure. */
  retryFinalize: () => Promise<void>;
  /** Re-runs the save after a failure, without re-running finalization. */
  retrySave: () => Promise<void>;
}

const LEVEL_POLL_MS = 80;

/** Recordings are a temporary, deliberate limit for now — see CAP_CHECK_MS effect below. */
const RECORDING_CAP_MS = 60 * 60 * 1000;
const RECORDING_WARNING_MS = 55 * 60 * 1000;
const CAP_CHECK_MS = 1000;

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
  const [sttNotice, setSttNotice] = useState<SttNotice | null>(null);
  const [lostSegments, setLostSegments] = useState<LostSegment[]>([]);
  const [finalizeStatus, setFinalizeStatus] = useState<FinalizeStatus>("idle");
  const [finalizedNote, setFinalizedNote] = useState<FinalizedNote | null>(null);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveWarnings, setSaveWarnings] = useState<string[]>([]);
  const [capWarning, setCapWarning] = useState(false);
  const [autoStoppedReason, setAutoStoppedReason] = useState<string | null>(null);

  const recorderRef = useRef<AudioRecorder | null>(null);
  const sessionRef = useRef<SttSession | null>(null);
  const transcriptRef = useRef("");
  // Raw chunks as emitted by the recorder (the same ones sent to STT), kept
  // so the full recording can be reassembled and uploaded once stop()
  // settles. These are continuation fragments of one MediaRecorder
  // instance, so concatenating them reproduces one playable file.
  const audioChunksRef = useRef<Blob[]>([]);
  const audioUploadRef = useRef<Promise<Awaited<ReturnType<UploadRecordingAudio>>> | null>(null);
  // These refs, not the state, are the source of truth: `stop` reads them
  // without being re-created on every ingested utterance.
  const todosRef = useRef<TodoItem[]>([]);
  const blocksRef = useRef<StructuredBlock[]>([]);
  const nextId = useRef(0);
  const startedAtRef = useRef<number | null>(null);
  // Elapsed recording seconds as of the last settled utterance; the best
  // known start point for a lost-segment range when the chain is exhausted.
  const lastFinalAtRef = useRef(0);
  const lostSegmentsRef = useRef<LostSegment[]>([]);
  const sttNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      if (sttNoticeTimerRef.current) clearTimeout(sttNoticeTimerRef.current);
    };
  }, []);

  /** Seconds elapsed since the recording started; 0 before start() runs. */
  const elapsedSeconds = useCallback(() => {
    return startedAtRef.current
      ? (Date.now() - startedAtRef.current) / 1000
      : 0;
  }, []);

  /** Runs the structuring passes over one settled utterance. */
  const ingestFinal = useCallback((segment: string) => {
    const cleaned = cleanTranscript(segment);
    if (!cleaned) return;

    lastFinalAtRef.current = elapsedSeconds();
    setPartial("");
    transcriptRef.current = appendSegment(transcriptRef.current, segment);
    setTranscript(transcriptRef.current);
    summaryRef.current?.push(transcriptRef.current);

    const detected = detectTodos(cleaned);
    if (detected.length > 0) {
      todosRef.current = [
        ...todosRef.current,
        ...detected.map((todo) => ({
          id: `todo-${nextId.current++}`,
          text: todo.text,
          trigger: todo.trigger,
          done: false,
        })),
      ];
      setTodos(todosRef.current);
    }

    const block = detectBlock(cleaned, () => `block-${nextId.current++}`);
    if (block) {
      blocksRef.current = [...blocksRef.current, block];
      setBlocks(blocksRef.current);
    }
  }, [elapsedSeconds]);

  /** Clears the notice after TRANSIENT_STT_NOTICE_MS, e.g. on a recovered failover. */
  const showTransientSttNotice = useCallback((notice: SttNotice) => {
    if (sttNoticeTimerRef.current) clearTimeout(sttNoticeTimerRef.current);
    setSttNotice(notice);
    sttNoticeTimerRef.current = setTimeout(() => {
      setSttNotice(null);
      sttNoticeTimerRef.current = null;
    }, TRANSIENT_STT_NOTICE_MS);
  }, []);

  /**
   * Reacts to a fallback-chain failover. A recovered failover is invisible to
   * the data (the tripped chunk is replayed on the next provider), so it only
   * gets a brief, non-blocking notice. An exhausted chain means this window
   * of audio has no transcript — that gets a standing notice and a concrete
   * lost-segment record that flows through to the saved note.
   */
  const handleDegraded = useCallback(
    (event: SttDegradationEvent) => {
      if (event.recovered) {
        showTransientSttNotice({
          severity: "info",
          message: "Switched transcription providers — nothing was lost.",
        });
        return;
      }

      const segment: LostSegment = {
        start: lastFinalAtRef.current,
        end: null,
        reason: "All transcription providers became unavailable.",
      };
      lostSegmentsRef.current = [...lostSegmentsRef.current, segment];
      setLostSegments(lostSegmentsRef.current);

      if (sttNoticeTimerRef.current) {
        clearTimeout(sttNoticeTimerRef.current);
        sttNoticeTimerRef.current = null;
      }
      setSttNotice({
        severity: "warning",
        message:
          "We lost part of this recording just now — the rest is still being captured.",
      });
    },
    [showTransientSttNotice],
  );

  const runSave = useCallback(async (note: FinalizedNote) => {
    const { requestSaveNote = defaultRequestSaveNote } = optionsRef.current;

    setSaveStatus("saving");
    setSaveError(null);

    const durationSeconds = startedAtRef.current
      ? Math.round((Date.now() - startedAtRef.current) / 1000)
      : undefined;

    // Runs concurrently with finalization (started back in stop()), so by
    // the time we get here the upload has often already settled.
    const upload = audioUploadRef.current
      ? await audioUploadRef.current.catch(() => null)
      : null;
    // { skipped: "too-large" } means the recording exceeded the storage
    // upload cap — surfaced as a warning rather than a silent no-audio
    // note, since the user should know playback wasn't saved and why.
    const tooLarge = upload !== null && !("path" in upload);
    const audioUrl = upload !== null && "path" in upload ? upload.path : null;

    try {
      const result = await requestSaveNote({
        transcript: transcriptRef.current,
        blocks: blocksRef.current,
        finalizedNote: note,
        lostSegments: lostSegmentsRef.current,
        durationSeconds,
        audioUrl,
      });
      setSavedNoteId(result.noteId);
      setSaveWarnings(
        tooLarge
          ? [
              ...result.warnings,
              "This recording was too long to save audio for — the note itself is safe.",
            ]
          : result.warnings,
      );
      setSaveStatus("done");
    } catch (saveFailure) {
      setSaveError(
        saveFailure instanceof Error && saveFailure.message
          ? saveFailure.message
          : "We couldn't save this note. Your transcript is still on screen — try again.",
      );
      setSaveStatus("error");
    }
  }, []);

  const runFinalization = useCallback(
    async (input: { transcript: string; todos: TodoItem[]; blocks: StructuredBlock[] }) => {
      const { requestFinalization = defaultRequestFinalization } =
        optionsRef.current;

      setFinalizeStatus("running");
      setFinalizeError(null);

      try {
        const note = await requestFinalization(input);
        setFinalizedNote(note);
        setFinalizeStatus("done");
        await runSave(note);
      } catch (finalizeFailure) {
        setFinalizeError(
          finalizeFailure instanceof Error && finalizeFailure.message
            ? finalizeFailure.message
            : "We couldn't finish this note. Your transcript is still here — try again.",
        );
        setFinalizeStatus("error");
      }
    },
    [runSave],
  );

  const start = useCallback(async () => {
    if (recorderRef.current) return;

    setStatus("starting");
    setError(null);
    setFinalizeStatus("idle");
    setFinalizedNote(null);
    setFinalizeError(null);
    setSaveStatus("idle");
    setSavedNoteId(null);
    setSaveError(null);
    setSaveWarnings([]);
    setCapWarning(false);
    setAutoStoppedReason(null);
    setSttNotice(null);
    setLostSegments([]);
    lostSegmentsRef.current = [];
    lastFinalAtRef.current = 0;
    if (sttNoticeTimerRef.current) {
      clearTimeout(sttNoticeTimerRef.current);
      sttNoticeTimerRef.current = null;
    }
    startedAtRef.current = Date.now();
    audioChunksRef.current = [];
    audioUploadRef.current = null;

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
        onDegraded: handleDegraded,
        onError: (sttError) => {
          if (!sttError.isRecoverable) setError(sttError.message);
        },
      });
      sessionRef.current = session;

      recorderRef.current = await startRecorder({
        onChunk: (chunk) => {
          audioChunksRef.current.push(chunk);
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
  }, [ingestFinal, handleDegraded]);

  const stop = useCallback(async () => {
    if (!recorderRef.current && !sessionRef.current) return;

    setStatus("stopping");
    const recorder = recorderRef.current;
    const session = sessionRef.current;
    recorderRef.current = null;
    sessionRef.current = null;

    await recorder?.stop();
    await session?.stop();

    // Close out any still-open lost-segment range (the chain never came
    // back before the user stopped recording) with a best-effort end marker.
    if (lostSegmentsRef.current.some((segment) => segment.end === null)) {
      const stoppedAt = elapsedSeconds();
      lostSegmentsRef.current = lostSegmentsRef.current.map((segment) =>
        segment.end === null ? { ...segment, end: stoppedAt } : segment,
      );
      setLostSegments(lostSegmentsRef.current);
    }

    // Kicked off here (not awaited) so it runs alongside finalization's LLM
    // round trip rather than adding its own latency to save time.
    if (audioChunksRef.current.length > 0) {
      const { uploadRecordingAudio = defaultUploadRecordingAudio } =
        optionsRef.current;
      const fullRecording = new Blob(audioChunksRef.current, {
        type: audioChunksRef.current[0].type || "audio/webm",
      });
      audioUploadRef.current = uploadRecordingAudio(fullRecording).catch(
        () => null,
      );
    }

    // Final pass so the summary reflects everything that was said.
    await summaryRef.current?.flush();
    summaryRef.current?.dispose();
    summaryRef.current = null;

    transcriptRef.current = finalizeTranscript(transcriptRef.current);
    setTranscript(transcriptRef.current);

    setPartial("");
    setStatus("idle");
    setCapWarning(false);

    // The recording is finalized then persisted (notes / note_blocks / tags)
    // via runFinalization -> runSave; see use-recording-session's runSave.
    if (transcriptRef.current.trim()) {
      await runFinalization({
        transcript: transcriptRef.current,
        todos: todosRef.current,
        blocks: blocksRef.current,
      });
    }
  }, [runFinalization, elapsedSeconds]);

  const retryFinalize = useCallback(async () => {
    if (!transcriptRef.current.trim()) return;
    await runFinalization({
      transcript: transcriptRef.current,
      todos: todosRef.current,
      blocks: blocksRef.current,
    });
  }, [runFinalization]);

  const retrySave = useCallback(async () => {
    if (!finalizedNote) return;
    await runSave(finalizedNote);
  }, [finalizedNote, runSave]);

  useEffect(() => {
    if (status !== "recording") return;

    const interval = setInterval(() => {
      const next = recorderRef.current?.readLevels();
      if (next) setLevels(next);
    }, LEVEL_POLL_MS);

    return () => clearInterval(interval);
  }, [status]);

  // 1-hour recording cap (live recording only, not uploads): a warning at
  // 55 minutes, an automatic stop at 60. This is a deliberate, temporary
  // limit, so the auto-stop message says so plainly rather than reading as
  // a bug.
  useEffect(() => {
    if (status !== "recording") return;

    const interval = setInterval(() => {
      const startedAt = startedAtRef.current;
      if (startedAt === null) return;
      const elapsed = Date.now() - startedAt;

      if (elapsed >= RECORDING_CAP_MS) {
        setAutoStoppedReason(
          "Recording stopped automatically — notes are currently limited to 1 hour.",
        );
        void stop();
        return;
      }

      if (elapsed >= RECORDING_WARNING_MS) {
        setCapWarning(true);
      }
    }, CAP_CHECK_MS);

    return () => clearInterval(interval);
  }, [status, stop]);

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
    sttNotice,
    lostSegments,
    finalizeStatus,
    finalizedNote,
    finalizeError,
    saveStatus,
    savedNoteId,
    saveError,
    saveWarnings,
    capWarning,
    autoStoppedReason,
    start,
    stop,
    retryFinalize,
    retrySave,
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
