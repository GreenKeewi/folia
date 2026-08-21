import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import type { NoteDetail } from "@/lib/notes/types";

const requestArchiveNote = vi.fn();
const requestDeleteNote = vi.fn();
const requestUpdateBlock = vi.fn();
const requestUpdateTitle = vi.fn();

vi.mock("@/lib/notes/client", () => ({
  requestArchiveNote: (...args: unknown[]) => requestArchiveNote(...args),
  requestDeleteNote: (...args: unknown[]) => requestDeleteNote(...args),
  requestUpdateBlock: (...args: unknown[]) => requestUpdateBlock(...args),
  requestUpdateTitle: (...args: unknown[]) => requestUpdateTitle(...args),
}));

const noteEditorMock = vi.fn((..._args: unknown[]) => <div data-testid="note-editor" />);
vi.mock("./note-editor", () => ({
  NoteEditor: (...args: unknown[]) => noteEditorMock(...args),
}));

vi.mock("./note-recording-view", () => ({
  NoteRecordingView: ({ note }: { note: NoteDetail }) => (
    <div data-testid="note-recording-view">{note.id}</div>
  ),
}));

import { NoteEditorPage } from "./note-editor-page";

const NOTE = { id: "note-1", title: "Test", blocks: [] } as unknown as NoteDetail;

describe("NoteEditorPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders NoteRecordingView when recordMode is true", () => {
    render(<NoteEditorPage note={NOTE} recordMode />);
    expect(screen.getByTestId("note-recording-view")).toHaveTextContent("note-1");
    expect(screen.queryByTestId("note-editor")).not.toBeInTheDocument();
  });

  it("renders NoteEditor by default when recordMode is false/omitted", () => {
    render(<NoteEditorPage note={NOTE} />);
    expect(screen.getByTestId("note-editor")).toBeInTheDocument();
    expect(screen.queryByTestId("note-recording-view")).not.toBeInTheDocument();
  });

  it("wires onUpdateTitle to requestUpdateTitle with the note id", () => {
    render(<NoteEditorPage note={NOTE} />);
    const { onUpdateTitle } = noteEditorMock.mock.calls[0][0] as {
      onUpdateTitle: (title: string) => void;
    };
    onUpdateTitle("New title");
    expect(requestUpdateTitle).toHaveBeenCalledWith("note-1", "New title");
  });

  it("wires onUpdateBlock to requestUpdateBlock with the note id", () => {
    render(<NoteEditorPage note={NOTE} />);
    const { onUpdateBlock } = noteEditorMock.mock.calls[0][0] as {
      onUpdateBlock: (blockId: string, content: string) => void;
    };
    onUpdateBlock("block-1", "content");
    expect(requestUpdateBlock).toHaveBeenCalledWith("note-1", "block-1", "content");
  });

  it("wires onDeleteNote and onArchiveNote to their request functions", () => {
    render(<NoteEditorPage note={NOTE} />);
    const { onDeleteNote, onArchiveNote } = noteEditorMock.mock.calls[0][0] as {
      onDeleteNote: (noteId: string) => void;
      onArchiveNote: (noteId: string) => void;
    };
    onDeleteNote("note-1");
    onArchiveNote("note-1");
    expect(requestDeleteNote).toHaveBeenCalledWith("note-1");
    expect(requestArchiveNote).toHaveBeenCalledWith("note-1");
  });
});
