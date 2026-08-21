import { describe, expect, it, vi } from "vitest";
import type { FormatDeps } from "./format";
import { formatTranscriptToBlocks } from "./format";
import type { FinalizedNote } from "@/lib/finalize/types";
import type { StructuredBlock } from "@/components/record/types";

function baseFinalizedNote(overrides: Partial<FinalizedNote> = {}): FinalizedNote {
  return {
    title: "Lecture on tides",
    summary: "The moon pulls the ocean.",
    tags: ["oceanography"],
    subject: null,
    todos: [{ text: "Read chapter 4", done: false, mergedFrom: ["raw-1"] }],
    educational: { isEducational: true, score: 1, signals: [], counterSignals: [] },
    studyGuide: null,
    flashcards: [{ front: "What causes tides?", back: "The moon's gravity." }],
    errors: [],
    ...overrides,
  };
}

const FALLBACK_BLOCKS: StructuredBlock[] = [
  { id: "b1", kind: "latex", source: "E=mc^2" },
];

function toolUseResponse(blocks: unknown) {
  return {
    content: [
      {
        type: "tool_use",
        id: "tool-1",
        name: "extract_structural_blocks",
        input: { blocks },
      },
    ],
  };
}

describe("formatTranscriptToBlocks", () => {
  it("uses the Haiku tool response for structural blocks on the happy path", async () => {
    const create = vi.fn(async () =>
      toolUseResponse([
        { kind: "latex", source: "x^2 + y^2 = z^2" },
        { kind: "chart", title: "Sales", points: [{ label: "Q1", value: 10 }, { label: "Q2", value: 20 }] },
      ]),
    );

    const drafts = await formatTranscriptToBlocks(
      {
        transcript: "The Pythagorean theorem is x squared plus y squared equals z squared.",
        blocks: FALLBACK_BLOCKS,
        finalizedNote: baseFinalizedNote(),
      },
      { client: { create } } as unknown as FormatDeps,
      { apiKey: "test-key" },
    );

    const types = drafts.map((d) => d.type);
    expect(types).toEqual(["transcript", "summary", "todo", "formula", "chart", "flashcard"]);

    const formula = drafts.find((d) => d.type === "formula");
    expect(formula?.content).toEqual({ source: "x^2 + y^2 = z^2" });
  });

  it("falls back to the live-detected blocks when the tool response is malformed", async () => {
    const create = vi.fn(async () => toolUseResponse("not-an-array"));

    const drafts = await formatTranscriptToBlocks(
      { transcript: "hello", blocks: FALLBACK_BLOCKS, finalizedNote: baseFinalizedNote() },
      { client: { create } } as unknown as FormatDeps,
      { apiKey: "test-key" },
    );

    const formula = drafts.find((d) => d.type === "formula");
    expect(formula?.content).toEqual({ source: "E=mc^2" });
  });

  it("falls back to the live-detected blocks when the model call throws", async () => {
    const create = vi.fn(async () => {
      throw new Error("boom");
    });

    const drafts = await formatTranscriptToBlocks(
      { transcript: "hello", blocks: FALLBACK_BLOCKS, finalizedNote: baseFinalizedNote() },
      { client: { create } } as unknown as FormatDeps,
      { apiKey: "test-key" },
    );

    const formula = drafts.find((d) => d.type === "formula");
    expect(formula?.content).toEqual({ source: "E=mc^2" });
  });

  it("falls back to the live-detected blocks when no API key is configured", async () => {
    const create = vi.fn(async () => toolUseResponse([]));

    const drafts = await formatTranscriptToBlocks(
      { transcript: "hello", blocks: FALLBACK_BLOCKS, finalizedNote: baseFinalizedNote() },
      {},
      { apiKey: undefined },
    );

    expect(create).not.toHaveBeenCalled();
    const formula = drafts.find((d) => d.type === "formula");
    expect(formula?.content).toEqual({ source: "E=mc^2" });
  });

  it("falls back to the live-detected blocks when the model call times out", async () => {
    const create = vi.fn(() => new Promise(() => {}));

    const drafts = await formatTranscriptToBlocks(
      { transcript: "hello", blocks: FALLBACK_BLOCKS, finalizedNote: baseFinalizedNote() },
      { client: { create }, timeoutMs: 20 } as unknown as FormatDeps,
      { apiKey: "test-key" },
    );

    const formula = drafts.find((d) => d.type === "formula");
    expect(formula?.content).toEqual({ source: "E=mc^2" });
  });

  it("marks the transcript block as lost and attaches the lost ranges when the STT chain was exhausted", async () => {
    const drafts = await formatTranscriptToBlocks(
      {
        transcript: "hello world",
        blocks: [],
        finalizedNote: baseFinalizedNote({ todos: [], flashcards: null, summary: null }),
        lostSegments: [{ start: 12, end: null, reason: "All transcription providers failed." }],
      },
      {},
      { apiKey: undefined },
    );

    const transcriptBlock = drafts.find((d) => d.type === "transcript");
    expect(transcriptBlock?.content).toMatchObject({
      text: "hello world",
      status: "lost",
      lostSegments: [{ start: 12, end: null, reason: "All transcription providers failed." }],
    });
    expect((transcriptBlock?.content as { note?: string }).note).toBeTruthy();
  });

  it("marks the transcript block complete when nothing was lost", async () => {
    const drafts = await formatTranscriptToBlocks(
      {
        transcript: "hello world",
        blocks: [],
        finalizedNote: baseFinalizedNote({ todos: [], flashcards: null, summary: null }),
      },
      {},
      { apiKey: undefined },
    );

    const transcriptBlock = drafts.find((d) => d.type === "transcript");
    expect(transcriptBlock?.content).toEqual({ text: "hello world", status: "complete" });
  });

  it("builds only a transcript block when there is nothing else", async () => {
    const drafts = await formatTranscriptToBlocks(
      {
        transcript: "just a transcript",
        blocks: [],
        finalizedNote: baseFinalizedNote({ todos: [], flashcards: null, summary: null }),
      },
      {},
      { apiKey: undefined },
    );

    expect(drafts.map((d) => d.type)).toEqual(["transcript"]);
  });
});
