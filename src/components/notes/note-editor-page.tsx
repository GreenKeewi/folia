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
import type { NoteTab } from "./note-tabs";
import { NoteRecordingView } from "./note-recording-view";
import { NoteUploadView } from "./note-upload-view";

export function NoteEditorPage({
  note,
  recordMode = false,
  defaultSummaryMode = "detail",
  defaultTab = "transcript",
}: {
  note: NoteDetail;
  recordMode?: boolean;
  defaultSummaryMode?: SummaryMode;
  /** "summary" on a repeat view of an already-opened note, "transcript" on a first view. Live recording always starts on Transcript regardless (see NoteRecordingView). */
  defaultTab?: NoteTab;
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
      defaultTab={defaultTab}
      onUpdateTitle={(title) => requestUpdateTitle(note.id, title)}
      onUpdateBlock={(blockId, content) =>
        requestUpdateBlock(note.id, blockId, content)
      }
      onDeleteNote={(noteId) => requestDeleteNote(noteId)}
      onArchiveNote={(noteId) => requestArchiveNote(noteId)}
    />
  );
}
