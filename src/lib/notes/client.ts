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
