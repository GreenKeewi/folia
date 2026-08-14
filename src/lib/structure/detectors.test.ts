import { describe, expect, it } from "vitest";
import { detectChart, detectLatex, detectMermaid } from "./detectors";

describe("detectLatex", () => {
  it.each([
    ["$$\\frac{a}{b}$$", "\\frac{a}{b}"],
    ["$x^2 + y^2 = z^2$", "x^2 + y^2 = z^2"],
    ["\\[\\sum_{i=1}^{n} i\\]", "\\sum_{i=1}^{n} i"],
    ["\\(\\alpha + \\beta\\)", "\\alpha + \\beta"],
  ])("extracts the body from delimited math %j", (input, expected) => {
    expect(detectLatex(input)).toBe(expected);
  });

  it("detects an undelimited LaTeX command", () => {
    expect(detectLatex("\\sqrt{x + 1}")).toBe("\\sqrt{x + 1}");
  });

  it("detects bare algebra with an equals sign and a power", () => {
    expect(detectLatex("E = mc^2")).toBe("E = mc^2");
  });

  it.each([
    "The meeting is at three o'clock.",
    "I paid $40 for lunch and it was worth it",
    "We should ship the feature this week.",
    "",
  ])("returns null for non-math %j", (input) => {
    expect(detectLatex(input)).toBeNull();
  });

  it("does not treat a long prose sentence with numbers as math", () => {
    expect(
      detectLatex("we had 3 people in the room and 4 more joined later on today"),
    ).toBeNull();
  });
});

describe("detectMermaid", () => {
  it.each([
    "graph TD\n  A --> B",
    "flowchart LR\n  A --> B",
    "sequenceDiagram\n  Alice->>Bob: hi",
    "pie title Budget",
  ])("passes through explicit mermaid source %j", (input) => {
    expect(detectMermaid(input)).toBe(input);
  });

  it("builds a flowchart from an arrow chain", () => {
    expect(detectMermaid("Draft -> Review -> Publish")).toBe(
      'flowchart LR\n  N0["Draft"] --> N1["Review"]\n  N1["Review"] --> N2["Publish"]',
    );
  });

  it("builds a flowchart from a spoken process with several hops", () => {
    expect(detectMermaid("first we draft, then we review, then we publish")).toBe(
      'flowchart LR\n  N0["we draft"] --> N1["we review"]\n  N1["we review"] --> N2["we publish"]',
    );
  });

  it.each([
    "I went to the shop and then came home.",
    "This is just a normal sentence about diagrams.",
    "",
  ])("returns null for %j", (input) => {
    expect(detectMermaid(input)).toBeNull();
  });
});

describe("detectChart", () => {
  it("extracts labelled numeric pairs written with colons", () => {
    expect(detectChart("Revenue split: marketing: 40, sales: 55, ops: 5")).toMatchObject({
      points: [
        { label: "marketing", value: 40 },
        { label: "sales", value: 55 },
        { label: "ops", value: 5 },
      ],
    });
  });

  it("extracts pairs from spoken 'X was N' phrasing", () => {
    expect(detectChart("January was 120, February was 145, March was 160")).toMatchObject({
      points: [
        { label: "January", value: 120 },
        { label: "February", value: 145 },
        { label: "March", value: 160 },
      ],
    });
  });

  it("extracts a number-first phrasing when a chart cue is present", () => {
    expect(
      detectChart("Show the revenue breakdown: 40% for ads and 60% for direct")
        ?.points,
    ).toEqual([
      { label: "ads", value: 40 },
      { label: "direct", value: 60 },
    ]);
  });

  it("picks up a title when the speaker names the chart", () => {
    expect(detectChart("Quarterly revenue chart: Q1: 10, Q2: 20")?.title).toBe(
      "Quarterly revenue",
    );
  });

  it("strips thousands separators from values", () => {
    expect(detectChart("desktop: 1,200, mobile: 3,400")?.points).toEqual([
      { label: "desktop", value: 1200 },
      { label: "mobile", value: 3400 },
    ]);
  });

  it("requires at least two data points", () => {
    expect(detectChart("sales: 40")).toBeNull();
  });

  it.each([
    "We met at 3 and left at 5.",
    "I need to call the bank tomorrow.",
    "",
  ])("returns null for prose without chartable data %j", (input) => {
    expect(detectChart(input)).toBeNull();
  });
});
