"use client";

import type { NoteDetail } from "@/lib/notes/types";
import {
  requestDeleteNote,
  requestUpdateBlock,
  requestUpdateTitle,
} from "@/lib/notes/client";
import { NoteEditor } from "./note-editor";

export function NoteEditorPage({ note }: { note: NoteDetail }) {
  return (
    <NoteEditor
      note={note}
      onUpdateTitle={(title) => requestUpdateTitle(note.id, title)}
      onUpdateBlock={(blockId, content) =>
        requestUpdateBlock(note.id, blockId, content)
      }
      onDeleteNote={(noteId) => requestDeleteNote(noteId)}
    />
  );
}
