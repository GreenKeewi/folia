import { describe, expect, it } from "vitest";
import {
  generateFlashcardsStub,
  generateStudyGuideStub,
  generateSummaryStub,
  generateSubjectStub,
  generateTagsStub,
  generateTitleStub,
} from "./generators";

const title = (transcript: string) => generateTitleStub({ transcript });

describe("generateTitleStub", () => {
  it.each([
    ["Today we are looking at the derivative.", "The derivative"],
    ["Okay, so today we're going to look at photosynthesis.", "Photosynthesis"],
    ["Alright, let's talk about the French Revolution.", "The French Revolution"],
    ["In this lecture we will cover binary search trees.", "Binary search trees"],
    ["Um, so I want to discuss enzyme kinetics.", "Enzyme kinetics"],
  ])("strips the spoken lead-in from %j", async (transcript, expected) => {
    await expect(title(transcript)).resolves.toBe(expected);
  });

  it("keeps a sentence that is already title-shaped", async () => {
    await expect(title("Newton's second law of motion.")).resolves.toBe(
      "Newton's second law of motion",
    );
  });

  it("does not end a title on a dangling preposition or article", async () => {
    const result = await title(
      "We are going to spend the whole session working through the",
    );

    expect(result).not.toMatch(/\b(the|at|about|of|to)$/i);
  });

  it("falls back rather than returning an empty title when the sentence is all lead-in", async () => {
    await expect(title("So today we are going to look at.")).resolves.not.toBe("");
  });

  it("names an untitled note when there is nothing to work from", async () => {
    await expect(title("")).resolves.toBe("Untitled note");
  });

  it("stays within a headline-sized length", async () => {
    const result = await title(
      "Today we are looking at the way that a compiler lowers an abstract syntax tree into intermediate representation before optimisation.",
    );

    expect(result.split(/\s+/).length).toBeLessThanOrEqual(8);
  });
});

describe("the other stubs produce plausible content", () => {
  const LECTURE = `Today we are looking at the derivative. A derivative is defined as the instantaneous rate of change of a function. First, consider a straight line, because its slope is the same everywhere. Second, look at a curve, which means the slope changes at every point. For example, the derivative of x squared is two x. Therefore the derivative gives us the slope of the tangent line.`;

  it("summarises across the whole recording, not just the opening", async () => {
    const summary = await generateSummaryStub({ transcript: LECTURE });

    expect(summary).toContain("derivative");
    expect(summary).not.toMatch(/lorem|placeholder|todo/i);
    expect(summary.split(/(?<=[.!?])\s+/).length).toBeLessThanOrEqual(3);
  });

  it("extracts topic tags without stopwords", async () => {
    const tags = await generateTagsStub({ transcript: LECTURE });

    expect(tags).toContain("derivative");
    expect(tags).not.toContain("because");
    expect(tags.length).toBeLessThanOrEqual(5);
  });

  it("builds a study guide with real sentences under each heading", async () => {
    const guide = await generateStudyGuideStub({ transcript: LECTURE });

    expect(guide.sections.length).toBeGreaterThan(0);
    for (const section of guide.sections) {
      expect(section.heading).not.toMatch(/lorem|placeholder|todo/i);
      expect(section.points.length).toBeGreaterThan(0);
    }
  });

  it("turns dictated definitions into question-and-answer flashcards", async () => {
    const cards = await generateFlashcardsStub({ transcript: LECTURE });

    expect(cards[0].front).toBe("What is a derivative?");
    expect(cards[0].back).toMatch(/^The instantaneous rate of change/);
  });

  it("keeps acronyms uppercase in a flashcard question", async () => {
    const cards = await generateFlashcardsStub({
      transcript: "DNA is defined as the molecule that carries genetic information.",
    });

    expect(cards[0].front).toBe("What is DNA?");
  });
});

describe("generateSubjectStub", () => {
  it("reuses an existing subject when the transcript's dominant topic matches one", async () => {
    const result = await generateSubjectStub({
      transcript:
        "Today we're going to look at calculus. Calculus is the study of continuous change, and derivatives are central to calculus.",
      existingSubjects: ["Calculus", "History"],
    });
    expect(result).toBe("Calculus");
  });

  it("proposes a new subject when nothing in the existing list fits", async () => {
    const result = await generateSubjectStub({
      transcript:
        "Grocery list for the week: milk, eggs, bread, and coffee filters.",
      existingSubjects: ["Calculus", "History"],
    });
    expect(result).not.toBe("Calculus");
    expect(result).not.toBe("History");
    expect(result.length).toBeGreaterThan(0);
  });

  it("proposes a subject from the dominant topic when there is no existing vocabulary", async () => {
    const result = await generateSubjectStub({
      transcript: "The mitochondria is the powerhouse of the cell. Mitochondria produce ATP.",
      existingSubjects: [],
    });
    expect(result.length).toBeGreaterThan(0);
  });
});
