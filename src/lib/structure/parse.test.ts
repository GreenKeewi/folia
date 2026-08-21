import { describe, expect, it } from "vitest";
import { parseRawTodos, parseStructuredBlocks } from "./parse";

describe("parseStructuredBlocks", () => {
  it("returns an empty array for non-array input", () => {
    expect(parseStructuredBlocks(null)).toEqual([]);
    expect(parseStructuredBlocks(undefined)).toEqual([]);
    expect(parseStructuredBlocks("not an array")).toEqual([]);
    expect(parseStructuredBlocks({})).toEqual([]);
  });

  it("parses latex and mermaid blocks", () => {
    const result = parseStructuredBlocks([
      { id: "1", kind: "latex", source: "x^2" },
      { id: "2", kind: "mermaid", source: "graph TD; A-->B" },
    ]);

    expect(result).toEqual([
      { id: "1", kind: "latex", source: "x^2" },
      { id: "2", kind: "mermaid", source: "graph TD; A-->B" },
    ]);
  });

  it("drops latex/mermaid entries with a non-string source", () => {
    const result = parseStructuredBlocks([{ id: "1", kind: "latex", source: 42 }]);
    expect(result).toEqual([]);
  });

  it("parses chart blocks with valid points and an optional title", () => {
    const result = parseStructuredBlocks([
      {
        id: "c1",
        kind: "chart",
        title: "Scores",
        points: [
          { label: "A", value: 1 },
          { label: "B", value: 2 },
        ],
      },
    ]);

    expect(result).toEqual([
      {
        id: "c1",
        kind: "chart",
        title: "Scores",
        points: [
          { label: "A", value: 1 },
          { label: "B", value: 2 },
        ],
      },
    ]);
  });

  it("drops individual malformed chart points but keeps valid ones", () => {
    const result = parseStructuredBlocks([
      {
        id: "c1",
        kind: "chart",
        points: [
          { label: "A", value: 1 },
          { label: "bad", value: "not a number" },
          { label: 42, value: 3 },
          null,
        ],
      },
    ]);

    expect(result).toEqual([
      { id: "c1", kind: "chart", title: undefined, points: [{ label: "A", value: 1 }] },
    ]);
  });

  it("drops a chart block entirely when no points survive", () => {
    const result = parseStructuredBlocks([
      { id: "c1", kind: "chart", points: [{ label: "bad", value: NaN }] },
    ]);
    expect(result).toEqual([]);
  });

  it("drops chart blocks whose points is not an array", () => {
    expect(parseStructuredBlocks([{ id: "c1", kind: "chart", points: "nope" }])).toEqual(
      [],
    );
  });

  it("drops entries missing or with a non-string id", () => {
    expect(
      parseStructuredBlocks([{ kind: "latex", source: "x" }, { id: 5, kind: "latex", source: "x" }]),
    ).toEqual([]);
  });

  it("drops entries with an unrecognized kind", () => {
    expect(parseStructuredBlocks([{ id: "1", kind: "unknown", source: "x" }])).toEqual(
      [],
    );
  });

  it("drops non-object entries", () => {
    expect(parseStructuredBlocks([null, 42, "string", true])).toEqual([]);
  });

  it("caps the number of blocks parsed at MAX_BLOCKS", () => {
    const entries = Array.from({ length: 600 }, (_, i) => ({
      id: `id-${i}`,
      kind: "latex" as const,
      source: "x",
    }));
    expect(parseStructuredBlocks(entries)).toHaveLength(500);
  });
});

describe("parseRawTodos", () => {
  it("returns an empty array for non-array input", () => {
    expect(parseRawTodos(null)).toEqual([]);
    expect(parseRawTodos("nope")).toEqual([]);
  });

  it("parses a well-formed todo", () => {
    const result = parseRawTodos([
      { id: "t1", text: "Buy milk", trigger: "remind me to", done: true },
    ]);
    expect(result).toEqual([
      { id: "t1", text: "Buy milk", trigger: "remind me to", done: true },
    ]);
  });

  it("defaults optional fields when absent", () => {
    const result = parseRawTodos([{ text: "Call mom" }]);
    expect(result).toEqual([
      { id: undefined, text: "Call mom", trigger: undefined, done: false },
    ]);
  });

  it("drops entries with missing, empty, or whitespace-only text", () => {
    const result = parseRawTodos([
      { text: "" },
      { text: "   " },
      {},
      { text: 42 },
    ]);
    expect(result).toEqual([]);
  });

  it("coerces a non-true done value to false", () => {
    const result = parseRawTodos([{ text: "Task", done: "yes" }]);
    expect(result[0].done).toBe(false);
  });

  it("drops non-object entries", () => {
    expect(parseRawTodos([null, 1, "x"])).toEqual([]);
  });

  it("caps the number of todos parsed at MAX_TODOS", () => {
    const entries = Array.from({ length: 600 }, (_, i) => ({ text: `todo ${i}` }));
    expect(parseRawTodos(entries)).toHaveLength(500);
  });
});
