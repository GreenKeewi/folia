"use client";

import type { NoteDetail } from "@/lib/notes/types";
import {
  requestArchiveNote,
  requestDeleteNote,
  requestUpdateBlock,
  requestUpdateTitle,
} from "@/lib/notes/client";
import { NoteEditor } from "./note-editor";
import { NoteRecordingView } from "./note-recording-view";

export function NoteEditorPage({
  note,
  recordMode = false,
}: {
  note: NoteDetail;
  recordMode?: boolean;
}) {
  if (recordMode) {
    return <NoteRecordingView note={note} />;
  }

  return (
    <NoteEditor
      note={note}
      onUpdateTitle={(title) => requestUpdateTitle(note.id, title)}
      onUpdateBlock={(blockId, content) =>
        requestUpdateBlock(note.id, blockId, content)
      }
      onDeleteNote={(noteId) => requestDeleteNote(noteId)}
      onArchiveNote={(noteId) => requestArchiveNote(noteId)}
    />
  );
}
