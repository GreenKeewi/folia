import { describe, expect, it } from "vitest";
import { buildNoteBlocks, noteSnippet } from "./blocks";
import type { FinalizedNote } from "@/lib/finalize/types";

function finalized(overrides: Partial<FinalizedNote> = {}): FinalizedNote {
  return {
    title: "Photosynthesis",
    summary: "Light reactions convert photons into chemical energy.",
    tags: ["biology"],
    subject: null,
    todos: [],
    educational: {
      isEducational: true,
      score: 0.9,
      signals: [],
      counterSignals: [],
    },
    studyGuide: null,
    flashcards: null,
    errors: [],
    ...overrides,
  };
}

describe("buildNoteBlocks", () => {
  it("puts the summary first, then to-dos, then the transcript", () => {
    const blocks = buildNoteBlocks({
      note: finalized({
        todos: [{ text: "Read chapter 4", done: false, mergedFrom: [] }],
      }),
      segments: [
        { text: "Chlorophyll absorbs light.", start: 0, end: 4 },
        { text: "That drives the electron chain.", start: 4, end: 9 },
      ],
      structured: [],
    });

    expect(blocks.map((block) => block.type)).toEqual([
      "summary",
      "todo",
      "transcript",
      "transcript",
    ]);
    expect(blocks.map((block) => block.order)).toEqual([0, 1, 2, 3]);
  });

  it("carries transcript timestamps through so the audio player can seek", () => {
    const [block] = buildNoteBlocks({
      note: finalized({ summary: null }),
      segments: [{ text: "Chlorophyll absorbs light.", start: 1.5, end: 4.25 }],
      structured: [],
    });

    expect(block).toMatchObject({
      type: "transcript",
      content: { text: "Chlorophyll absorbs light." },
      timestampStart: 1.5,
      timestampEnd: 4.25,
    });
  });

  it("maps structured blocks onto their schema types", () => {
    const blocks = buildNoteBlocks({
      note: finalized({ summary: null }),
      segments: [],
      structured: [
        { id: "a", kind: "latex", source: "e = mc^2" },
        { id: "b", kind: "mermaid", source: "graph TD; A-->B" },
        { id: "c", kind: "chart", title: "Yield", points: [{ label: "Q1", value: 3 }] },
      ],
    });

    expect(blocks).toEqual([
      { type: "formula", content: { source: "e = mc^2" }, order: 0, timestampStart: null, timestampEnd: null },
      { type: "diagram", content: { source: "graph TD; A-->B" }, order: 1, timestampStart: null, timestampEnd: null },
      {
        type: "chart",
        content: { title: "Yield", points: [{ label: "Q1", value: 3 }] },
        order: 2,
        timestampStart: null,
        timestampEnd: null,
      },
    ]);
  });

  it("stores the study guide as a headed summary block and flashcards as one block", () => {
    const blocks = buildNoteBlocks({
      note: finalized({
        summary: null,
        studyGuide: { sections: [{ heading: "Light reactions", points: ["Photons hit PSII"] }] },
        flashcards: [{ front: "What is ATP?", back: "Cellular energy currency." }],
      }),
      segments: [],
      structured: [],
    });

    expect(blocks[0]).toMatchObject({
      type: "summary",
      content: {
        heading: "Study guide",
        sections: [{ heading: "Light reactions", points: ["Photons hit PSII"] }],
      },
    });
    expect(blocks[1]).toMatchObject({
      type: "flashcard",
      content: { cards: [{ front: "What is ATP?", back: "Cellular energy currency." }] },
    });
  });

  it("emits no to-do block when the note has no to-dos", () => {
    const blocks = buildNoteBlocks({
      note: finalized(),
      segments: [],
      structured: [],
    });

    expect(blocks.some((block) => block.type === "todo")).toBe(false);
  });

  it("returns nothing for an empty note rather than blank blocks", () => {
    expect(
      buildNoteBlocks({
        note: finalized({ summary: null, tags: null, title: null }),
        segments: [{ text: "   ", start: 0, end: 1 }],
        structured: [],
      }),
    ).toEqual([]);
  });
});

describe("noteSnippet", () => {
  it("prefers the summary text", () => {
    expect(
      noteSnippet([
        { id: "1", type: "transcript", content: { text: "Raw talk." }, order: 1, timestampStart: null, timestampEnd: null },
        { id: "2", type: "summary", content: { text: "The recap." }, order: 0, timestampStart: null, timestampEnd: null },
      ]),
    ).toBe("The recap.");
  });

  it("falls back to the first transcript segment", () => {
    expect(
      noteSnippet([
        { id: "1", type: "transcript", content: { text: "Raw talk." }, order: 1, timestampStart: null, timestampEnd: null },
      ]),
    ).toBe("Raw talk.");
  });

  it("returns null when there is no prose to show", () => {
    expect(noteSnippet([])).toBeNull();
  });
});
