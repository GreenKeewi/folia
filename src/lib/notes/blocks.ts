import type { StructuredBlock } from "@/components/record/types";
import type { NoteBlock, NoteBlockDraft, PersistableNote } from "./types";

/** One settled utterance, with its offset from the start of the recording. */
export interface TranscriptSegment {
  text: string;
  start: number;
  end: number;
}

export interface BuildNoteBlocksInput {
  note: PersistableNote;
  segments: TranscriptSegment[];
  structured: StructuredBlock[];
}

/**
 * Flattens a finalized note into the ordered `note_blocks` rows to insert.
 * Reading order, not detection order: the recap and to-dos sit above the
 * transcript, and study aids sit below it.
 */
export function buildNoteBlocks({
  note,
  segments,
  structured,
}: BuildNoteBlocksInput): NoteBlockDraft[] {
  const drafts: Omit<NoteBlockDraft, "order">[] = [];

  if (note.summary?.trim()) {
    drafts.push({
      type: "summary",
      content: { text: note.summary.trim() },
      timestampStart: null,
      timestampEnd: null,
    });
  }

  if (note.todos.length > 0) {
    drafts.push({
      type: "todo",
      content: {
        items: note.todos.map((todo) => ({ text: todo.text, done: todo.done })),
      },
      timestampStart: null,
      timestampEnd: null,
    });
  }

  for (const segment of segments) {
    if (!segment.text.trim()) continue;
    drafts.push({
      type: "transcript",
      content: { text: segment.text.trim() },
      timestampStart: segment.start,
      timestampEnd: segment.end,
    });
  }

  for (const block of structured) {
    drafts.push(toStructuredDraft(block));
  }

  if (note.studyGuide && note.studyGuide.sections.length > 0) {
    drafts.push({
      type: "summary",
      content: { heading: "Study guide", sections: note.studyGuide.sections },
      timestampStart: null,
      timestampEnd: null,
    });
  }

  if (note.flashcards && note.flashcards.length > 0) {
    drafts.push({
      type: "flashcard",
      content: { cards: note.flashcards },
      timestampStart: null,
      timestampEnd: null,
    });
  }

  return drafts.map((draft, order) => ({ ...draft, order }) as NoteBlockDraft);
}

function toStructuredDraft(
  block: StructuredBlock,
): Omit<NoteBlockDraft, "order"> {
  switch (block.kind) {
    case "latex":
      return {
        type: "formula",
        content: { source: block.source },
        timestampStart: null,
        timestampEnd: null,
      };
    case "mermaid":
      return {
        type: "diagram",
        content: { source: block.source },
        timestampStart: null,
        timestampEnd: null,
      };
    case "chart":
      return {
        type: "chart",
        content: { title: block.title, points: block.points },
        timestampStart: null,
        timestampEnd: null,
      };
  }
}

/** The preview line shown on a gallery card. */
export function noteSnippet(blocks: NoteBlock[]): string | null {
  for (const block of blocks) {
    if (block.type === "summary" && block.content.text?.trim()) {
      return block.content.text.trim();
    }
  }

  for (const block of blocks) {
    if (block.type === "transcript" && block.content.text.trim()) {
      return block.content.text.trim();
    }
  }

  return null;
}
