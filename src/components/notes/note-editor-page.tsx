"use client";

import type { NoteDetail } from "@/lib/notes/types";
import type { SummaryMode } from "@/lib/structure/summary";
import {
  requestArchiveNote,
  requestDeleteNote,
  requestUpdateBlock,
  requestUpdateTitle,
} from "@/lib/notes/client";
import { NoteEditor } from "./note-editor";
import { NoteRecordingView } from "./note-recording-view";
import { NoteUploadView } from "./note-upload-view";

export function NoteEditorPage({
  note,
  recordMode = false,
  defaultSummaryMode = "detail",
}: {
  note: NoteDetail;
  recordMode?: boolean;
  defaultSummaryMode?: SummaryMode;
}) {
  if (note.status === "processing" || note.status === "failed") {
    return <NoteUploadView note={note} />;
  }

  if (recordMode) {
    return <NoteRecordingView note={note} defaultSummaryMode={defaultSummaryMode} />;
  }

  return (
    <NoteEditor
      note={note}
      defaultSummaryMode={defaultSummaryMode}
      onUpdateTitle={(title) => requestUpdateTitle(note.id, title)}
      onUpdateBlock={(blockId, content) =>
        requestUpdateBlock(note.id, blockId, content)
      }
      onDeleteNote={(noteId) => requestDeleteNote(noteId)}
      onArchiveNote={(noteId) => requestArchiveNote(noteId)}
    />
  );
}
