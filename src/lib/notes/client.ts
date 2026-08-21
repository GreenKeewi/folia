import type { FinalizedNote } from "@/lib/finalize/types";
import type { StructuredBlock } from "@/components/record/types";
import type { LostSegment } from "@/lib/notes/types";

export interface SaveNoteRequest {
  transcript: string;
  blocks: StructuredBlock[];
  finalizedNote: FinalizedNote;
  /** Windows where the STT fallback chain was exhausted mid-recording. */
  lostSegments?: LostSegment[];
  durationSeconds?: number;
  /** Storage path of the recording (see SaveNoteInput.audioUrl). */
  audioUrl?: string | null;
  folderId?: string | null;
  /** When set, updates this existing (draft) note instead of inserting a new one. */
  noteId?: string;
}

export interface SaveNoteResponse {
  noteId: string;
  warnings: string[];
}

export type RequestSaveNote = (input: SaveNoteRequest) => Promise<SaveNoteResponse>;

const GENERIC_ERROR =
  "We couldn't save this note. Your transcript is still on screen — try again.";

/** Browser-side caller for `POST /api/notes`. */
export const requestSaveNote: RequestSaveNote = async (input) => {
  let response: Response;
  try {
    response = await fetch("/api/notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    throw new Error(
      "We couldn't reach Folia to save this note. Check your connection and try again.",
    );
  }

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : GENERIC_ERROR;
    throw new Error(message);
  }

  if (typeof body !== "object" || body === null || !("noteId" in body)) {
    throw new Error(GENERIC_ERROR);
  }

  const { noteId, warnings } = body as { noteId: string; warnings?: string[] };
  return { noteId, warnings: warnings ?? [] };
};

const CREATE_DRAFT_ERROR = "We couldn't start a new note. Please try again.";

export type RequestCreateDraftNote = () => Promise<{ noteId: string }>;

/** Browser-side caller for `POST /api/notes/draft`. */
export const requestCreateDraftNote: RequestCreateDraftNote = async () => {
  let response: Response;
  try {
    response = await fetch("/api/notes/draft", { method: "POST" });
  } catch {
    throw new Error(
      "We couldn't reach Folia to start this note. Check your connection and try again.",
    );
  }

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : CREATE_DRAFT_ERROR;
    throw new Error(message);
  }

  if (typeof body !== "object" || body === null || !("noteId" in body)) {
    throw new Error(CREATE_DRAFT_ERROR);
  }

  return { noteId: (body as { noteId: string }).noteId };
};

const UPLOAD_ERROR = "We couldn't upload that file. Please try again.";

export type RequestUploadAudio = (
  file: File,
  durationSeconds?: number | null,
) => Promise<{ noteId: string }>;

/**
 * Browser-side caller for `POST /api/notes/upload`. `durationSeconds`, when
 * known (see `readAudioDuration` in upload-audio-button.tsx), is stored on
 * the note immediately so the processing view can show a real ETA instead
 * of a generic "this takes a while" message.
 */
export const requestUploadAudio: RequestUploadAudio = async (file, durationSeconds) => {
  const form = new FormData();
  form.append("file", file, file.name);
  if (typeof durationSeconds === "number" && Number.isFinite(durationSeconds)) {
    form.append("durationSeconds", String(Math.round(durationSeconds)));
  }

  let response: Response;
  try {
    response = await fetch("/api/notes/upload", { method: "POST", body: form });
  } catch {
    throw new Error(
      "We couldn't reach Folia to upload this file. Check your connection and try again.",
    );
  }

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : UPLOAD_ERROR;
    throw new Error(message);
  }

  if (typeof body !== "object" || body === null || !("noteId" in body)) {
    throw new Error(UPLOAD_ERROR);
  }

  return { noteId: (body as { noteId: string }).noteId };
};

export interface NoteProcessingStatusResponse {
  status: string;
  processingError: string | null;
}

export type RequestNoteStatus = (noteId: string) => Promise<NoteProcessingStatusResponse>;

/** Browser-side caller for `GET /api/notes/[noteId]/status`, used to poll an upload in progress. */
export const requestNoteStatus: RequestNoteStatus = async (noteId) => {
  const response = await fetch(`/api/notes/${noteId}/status`);
  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : "We couldn't check on this note. Please try again.";
    throw new Error(message);
  }

  return body as NoteProcessingStatusResponse;
};

const RETRY_PROCESSING_ERROR = "We couldn't retry this note. Please try again.";

export type RequestRetryProcessing = (noteId: string) => Promise<void>;

/** Browser-side caller for `POST /api/notes/[noteId]/retry-processing`. */
export const requestRetryProcessing: RequestRetryProcessing = async (noteId) => {
  const response = await fetch(`/api/notes/${noteId}/retry-processing`, { method: "POST" });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : RETRY_PROCESSING_ERROR;
    throw new Error(message);
  }
};

const UPDATE_ERROR = "We couldn't save that change. Please try again.";

const DELETE_ERROR = "We couldn't delete that note. Please try again.";

export type RequestUpdateTitle = (noteId: string, title: string) => Promise<void>;

/** Browser-side caller for `PATCH /api/notes/[noteId]`. */
export const requestUpdateTitle: RequestUpdateTitle = async (noteId, title) => {
  const response = await fetch(`/api/notes/${noteId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title }),
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : UPDATE_ERROR;
    throw new Error(message);
  }
};

export type RequestDeleteNote = (noteId: string) => Promise<void>;

/** Browser-side caller for `DELETE /api/notes/[noteId]`. */
export const requestDeleteNote: RequestDeleteNote = async (noteId) => {
  const response = await fetch(`/api/notes/${noteId}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : DELETE_ERROR;
    throw new Error(message);
  }
};

const ARCHIVE_ERROR = "We couldn't archive that note. Please try again.";
const RESTORE_ERROR = "We couldn't restore that note. Please try again.";

export type RequestArchiveNote = (noteId: string) => Promise<void>;

/** Browser-side caller for `POST /api/notes/[noteId]/archive`. */
export const requestArchiveNote: RequestArchiveNote = async (noteId) => {
  const response = await fetch(`/api/notes/${noteId}/archive`, {
    method: "POST",
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : ARCHIVE_ERROR;
    throw new Error(message);
  }
};

export type RequestUnarchiveNote = (noteId: string) => Promise<void>;

/** Browser-side caller for `DELETE /api/notes/[noteId]/archive` (restore). */
export const requestUnarchiveNote: RequestUnarchiveNote = async (noteId) => {
  const response = await fetch(`/api/notes/${noteId}/archive`, {
    method: "DELETE",
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : RESTORE_ERROR;
    throw new Error(message);
  }
};

export type RequestUpdateBlock = (
  noteId: string,
  blockId: string,
  content: Record<string, unknown>,
) => Promise<void>;

/** Browser-side caller for `PATCH /api/notes/[noteId]/blocks/[blockId]`. */
export const requestUpdateBlock: RequestUpdateBlock = async (
  noteId,
  blockId,
  content,
) => {
  const response = await fetch(`/api/notes/${noteId}/blocks/${blockId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content }),
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      typeof body === "object" && body !== null && "error" in body
        ? String((body as { error: unknown }).error)
        : UPDATE_ERROR;
    throw new Error(message);
  }
};

const LIVE_SUMMARY_ERROR = "Could not refresh the summary.";

/**
 * Browser-side caller for `POST /api/notes/[noteId]/live-summary` — the
 * cheap, debounced summary shown while a note is actively recording. Matches
 * the `Summarize` signature (src/lib/structure/summary.ts) so it can be
 * passed straight into `createSummaryScheduler` as its `summarize` option.
 */
export function createLiveSummarizeClient(noteId: string) {
  return async (transcript: string): Promise<string> => {
    let response: Response;
    try {
      response = await fetch(`/api/notes/${noteId}/live-summary`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transcript }),
      });
    } catch {
      throw new Error(LIVE_SUMMARY_ERROR);
    }

    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || typeof body !== "object" || body === null || !("summary" in body)) {
      throw new Error(LIVE_SUMMARY_ERROR);
    }
    return String((body as { summary: string }).summary);
  };
}
