import { describe, expect, it } from "vitest";
import { classifyEducational } from "./classify";
import type { StructuredBlock } from "@/components/record/types";

const LECTURE = `
Today we are looking at the derivative. A derivative is defined as the
instantaneous rate of change of a function. First, consider a straight line,
because its slope is the same everywhere. Second, look at a curve, which means
the slope changes at every point. For example, the derivative of x squared is
two x. Therefore the derivative gives us the slope of the tangent line.
`;

const BIOLOGY = `
An enzyme is called a biological catalyst. The reason is that it lowers the
activation energy of a reaction. There are three things to remember about
enzymes. First, they are specific to their substrate. Second, they are not
consumed by the reaction. Finally, they are sensitive to temperature and pH,
which means denaturing destroys their function.
`;

const JOURNAL = `
Today I woke up late and I felt awful about it. I'm exhausted from the week and
my mum called again about the trip in July. This evening I walked by the canal
for an hour because it was warm, and I think that helped a little. I should
probably go to bed earlier tonight and stop scrolling in bed.
`;

const MEETING = `
Quick standup before the sprint review. Attendees were Priya, Sam and me.
Action item: I need to send the revised deck to the client. We should circle
back on the pricing page after the retro. Priya will follow up with legal about
the contract, and we agreed to move the deadline to the end of the month.
`;

const TINY = "Right, so anyway. Yeah.";

const CHATTY_BUT_EMPTY = `
So for example I was thinking about the thing, for example the other thing, and
for example the third thing, which was fine and pretty good overall I guess, and
it went on like that for a while longer than I expected it to.
`;

describe("classifyEducational", () => {
  it.each([
    ["a maths lecture", LECTURE, true],
    ["a biology explainer", BIOLOGY, true],
    ["a personal journal entry", JOURNAL, false],
    ["meeting notes", MEETING, false],
    ["a near-empty transcript", TINY, false],
    ["prose repeating one cue", CHATTY_BUT_EMPTY, false],
    ["an empty transcript", "", false],
  ])("classifies %s as educational=%s", (_label, transcript, expected) => {
    expect(classifyEducational(transcript).isEducational).toBe(expected);
  });

  it("reports the cue categories that fired", () => {
    const verdict = classifyEducational(LECTURE);

    expect(verdict.signals).toEqual(
      expect.arrayContaining(["definition", "explanation", "structure"]),
    );
    expect(verdict.counterSignals).toEqual([]);
    expect(verdict.score).toBeGreaterThanOrEqual(3);
  });

  it("reports counter-signals for non-educational content", () => {
    expect(classifyEducational(MEETING).counterSignals).toContain("meeting");
    expect(classifyEducational(JOURNAL).counterSignals).toContain("journal");
  });

  it("treats a dictated LaTeX block as an extra teaching signal", () => {
    const borderline = `
      Let's work through the energy relation for a moment. The reason this
      matters is that mass and energy are interchangeable, which means a small
      mass carries an enormous amount of energy, because the speed of light is
      squared when you multiply it out.
    `;
    const blocks: StructuredBlock[] = [
      { id: "b1", kind: "latex", source: "E = mc^2" },
    ];

    expect(classifyEducational(borderline).isEducational).toBe(false);
    expect(classifyEducational(borderline, blocks).signals).toContain(
      "math-block",
    );
    expect(classifyEducational(borderline, blocks).isEducational).toBe(true);
  });

  it("does not let a chart block alone flip the verdict", () => {
    const blocks: StructuredBlock[] = [
      { id: "b1", kind: "chart", points: [{ label: "Q1", value: 10 }] },
    ];

    expect(classifyEducational(MEETING, blocks).isEducational).toBe(false);
  });
});
