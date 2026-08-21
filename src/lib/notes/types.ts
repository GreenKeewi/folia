import type { ChartPoint } from "@/lib/structure/detectors";
import type { FinalizedNote, Flashcard } from "@/lib/finalize/types";

/**
 * The parts of a finalized note that are actually written to the database. The
 * educational verdict and the per-artifact error list are diagnostics for the
 * recording screen, not note content, so they are deliberately not persisted.
 */
export type PersistableNote = Pick<
  FinalizedNote,
  "title" | "summary" | "tags" | "todos" | "studyGuide" | "flashcards"
>;

export type NoteBlockType =
  | "transcript"
  | "todo"
  | "formula"
  | "diagram"
  | "summary"
  | "chart"
  | "flashcard";

export interface NoteTodo {
  text: string;
  done: boolean;
}

export interface StudyGuideSection {
  heading: string;
  points: string[];
}

/**
 * A prose block. The recap carries only `text`; the finalization pass's study
 * guide rides on the same `summary` type with `sections` filled in, because the
 * `note_blocks.type` check constraint has no `study_guide` value and adding one
 * would need a migration to a table another PR owns.
 */
export interface SummaryContent {
  heading?: string;
  text?: string;
  sections?: StudyGuideSection[];
}

/** One window of the recording where transcription broke down entirely. */
export interface LostSegment {
  /** Seconds elapsed since recording start. */
  start: number;
  /** Seconds elapsed since recording start, or null when the loss ran to the end of the recording. */
  end: number | null;
  reason: string;
}

/**
 * The transcript block carries its own honesty flag: `status` is omitted or
 * `"complete"` when nothing went wrong, `"lost"` when one or more STT
 * providers were exhausted mid-recording and that window's audio has no
 * transcript. `lostSegments` gives the concrete ranges; `note` is a short
 * user-facing explanation to show alongside the transcript.
 */
export interface TranscriptContent {
  text: string;
  status?: "complete" | "degraded" | "lost";
  note?: string;
  lostSegments?: LostSegment[];
}

export type NoteBlockContent =
  | TranscriptContent
  | { items: NoteTodo[] }
  | { source: string }
  | { title?: string; points: ChartPoint[] }
  | { cards: Flashcard[] }
  | SummaryContent;

interface BlockShape<TType extends NoteBlockType, TContent> {
  type: TType;
  content: TContent;
  order: number;
  timestampStart: number | null;
  timestampEnd: number | null;
}

export type NoteBlockDraft =
  | BlockShape<"transcript", TranscriptContent>
  | BlockShape<"summary", SummaryContent>
  | BlockShape<"todo", { items: NoteTodo[] }>
  | BlockShape<"formula", { source: string }>
  | BlockShape<"diagram", { source: string }>
  | BlockShape<"chart", { title?: string; points: ChartPoint[] }>
  | BlockShape<"flashcard", { cards: Flashcard[] }>;

export type NoteBlock = NoteBlockDraft & { id: string };

/** A `note_blocks` row exactly as PostgREST returns it. */
export interface NoteBlockRow {
  id: string;
  type: NoteBlockType;
  content: unknown;
  order: number;
  timestamp_start: number | string | null;
  timestamp_end: number | string | null;
}

export interface Folder {
  id: string;
  name: string;
  color: string | null;
  createdAt: string;
}

/** One card in the gallery grid. */
export interface NoteSummary {
  id: string;
  title: string | null;
  snippet: string | null;
  createdAt: string;
  durationSeconds: number | null;
  folderId: string | null;
  archivedAt: string | null;
}

/** `active`/`archived` are the steady states; `processing`/`failed` only apply to an uploaded note still being transcribed. */
export type NoteProcessingStatus = "draft" | "active" | "empty" | "archived" | "processing" | "failed";

export interface NoteDetail {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
  durationSeconds: number | null;
  audioUrl: string | null;
  folderId: string | null;
  blocks: NoteBlock[];
  status: NoteProcessingStatus;
  processingError: string | null;
}

/** `numeric` columns arrive as strings over the wire; nulls stay null. */
function toSeconds(value: number | string | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toNoteBlock(row: NoteBlockRow): NoteBlock {
  return {
    id: row.id,
    type: row.type,
    content: (row.content ?? {}) as never,
    order: row.order,
    timestampStart: toSeconds(row.timestamp_start),
    timestampEnd: toSeconds(row.timestamp_end),
  } as NoteBlock;
}
