import { describe, expect, it, vi } from "vitest";
import { finalizeNote } from "./pipeline";

const LECTURE = `
Today we are looking at the derivative. A derivative is defined as the
instantaneous rate of change of a function. First, consider a straight line,
because its slope is the same everywhere. Second, look at a curve, which means
the slope changes at every point. For example, the derivative of x squared is
two x. Therefore the derivative gives us the slope of the tangent line.
`;

const JOURNAL = `
Today I woke up late and I felt awful about it. I'm exhausted from the week and
my mum called again about the trip in July. This evening I walked by the canal
for an hour because it was warm, and I think that helped a little.
`;

describe("finalizeNote", () => {
  it("returns every artifact for educational content", async () => {
    const note = await finalizeNote({ transcript: LECTURE });

    expect(note.title).toBeTruthy();
    expect(note.summary).toBeTruthy();
    expect(note.tags?.length).toBeGreaterThan(0);
    expect(note.educational.isEducational).toBe(true);
    expect(note.studyGuide?.sections.length).toBeGreaterThan(0);
    expect(note.flashcards?.length).toBeGreaterThan(0);
    expect(note.errors).toEqual([]);
  });

  it("omits the study guide and flashcards for non-educational content", async () => {
    const studyGuide = vi.fn();
    const flashcards = vi.fn();

    const note = await finalizeNote(
      { transcript: JOURNAL },
      { generateStudyGuide: studyGuide, generateFlashcards: flashcards },
    );

    expect(note.educational.isEducational).toBe(false);
    expect(note.studyGuide).toBeNull();
    expect(note.flashcards).toBeNull();
    expect(note.title).toBeTruthy();
    expect(note.summary).toBeTruthy();
    // The gate runs before generation so non-educational notes cost nothing.
    expect(studyGuide).not.toHaveBeenCalled();
    expect(flashcards).not.toHaveBeenCalled();
  });

  it("dedupes the to-dos carried over from the recording", async () => {
    const note = await finalizeNote({
      transcript: JOURNAL,
      todos: [
        { id: "1", text: "Book the dentist" },
        { id: "2", text: "Book the dentist appointment for Thursday" },
        { id: "3", text: "Renew the parking permit" },
      ],
    });

    expect(note.todos.map((todo) => todo.text)).toEqual([
      "Book the dentist appointment for Thursday",
      "Renew the parking permit",
    ]);
  });

  it("keeps the other artifacts when one generator throws", async () => {
    const note = await finalizeNote(
      { transcript: LECTURE },
      {
        generateTitle: async () => {
          throw new Error("title model unavailable");
        },
      },
    );

    expect(note.title).toBeNull();
    expect(note.errors).toEqual([
      { artifact: "title", message: "title model unavailable" },
    ]);
    expect(note.summary).toBeTruthy();
    expect(note.tags?.length).toBeGreaterThan(0);
    expect(note.studyGuide).not.toBeNull();
    expect(note.flashcards).not.toBeNull();
  });

  it("records every failure when several generators throw", async () => {
    const boom = (message: string) => async () => {
      throw new Error(message);
    };

    const note = await finalizeNote(
      { transcript: LECTURE },
      {
        generateSummary: boom("summary down"),
        generateFlashcards: boom("flashcards down"),
      },
    );

    expect(note.summary).toBeNull();
    expect(note.flashcards).toBeNull();
    expect(note.errors).toEqual(
      expect.arrayContaining([
        { artifact: "summary", message: "summary down" },
        { artifact: "flashcards", message: "flashcards down" },
      ]),
    );
    expect(note.title).toBeTruthy();
    expect(note.studyGuide).not.toBeNull();
  });

  it("labels a thrown non-Error with a readable message", async () => {
    const note = await finalizeNote(
      { transcript: LECTURE },
      {
        generateTags: async () => {
          throw "nope";
        },
      },
    );

    expect(note.errors).toEqual([
      { artifact: "tags", message: "Generation failed." },
    ]);
  });

  it("never rejects, so a stopped recording always resolves", async () => {
    await expect(
      finalizeNote(
        { transcript: LECTURE },
        {
          generateTitle: async () => {
            throw new Error("a");
          },
          generateSummary: async () => {
            throw new Error("b");
          },
          generateTags: async () => {
            throw new Error("c");
          },
          generateStudyGuide: async () => {
            throw new Error("d");
          },
          generateFlashcards: async () => {
            throw new Error("e");
          },
        },
      ),
    ).resolves.toMatchObject({ title: null, summary: null, tags: null });
  });

  it("skips generation for an empty transcript without crashing", async () => {
    const generateTitle = vi.fn();

    const note = await finalizeNote({ transcript: "" }, { generateTitle });

    expect(note).toMatchObject({
      title: null,
      summary: null,
      tags: null,
      studyGuide: null,
      flashcards: null,
      errors: [],
    });
    expect(generateTitle).not.toHaveBeenCalled();
  });

  it("still dedupes to-dos when the transcript is too short to summarize", async () => {
    const note = await finalizeNote({
      transcript: "Right, yeah.",
      todos: [
        { id: "1", text: "Call the bank" },
        { id: "2", text: "Call the bank back" },
      ],
    });

    expect(note.todos).toHaveLength(1);
    expect(note.title).toBeNull();
  });

  it("handles a transcript of only whitespace", async () => {
    await expect(finalizeNote({ transcript: "   \n  " })).resolves.toMatchObject(
      { title: null, todos: [] },
    );
  });

  it("produces readable stub artifacts rather than placeholder text", async () => {
    const note = await finalizeNote({ transcript: LECTURE });

    expect(note.title).not.toMatch(/todo|lorem|placeholder/i);
    expect(note.summary).not.toMatch(/todo|lorem|placeholder/i);
    expect(note.title?.length).toBeLessThanOrEqual(80);
    expect(note.flashcards?.[0].front).toMatch(/^What is /);
  });
});
