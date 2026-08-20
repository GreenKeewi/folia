import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const finalizeNote = vi.fn();
const listSubjectLabels = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: async () => ({}),
}));

vi.mock("@/lib/notes/queries", () => ({
  listSubjectLabels: (...args: unknown[]) => listSubjectLabels(...args),
}));

// The route sees a mockable `finalizeNote`; by default it runs the real
// pipeline, so these tests exercise the genuine artifact contract.
vi.mock("@/lib/finalize", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/finalize")>()),
  finalizeNote: (...args: unknown[]) => finalizeNote(...args),
}));

import { finalizeNote as realFinalizeNote } from "@/lib/finalize/pipeline";
import { POST } from "./route";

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

function postRequest(body: unknown, raw?: string) {
  return new Request("http://localhost/api/notes/finalize", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw ?? JSON.stringify(body),
  });
}

describe("POST /api/notes/finalize", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    finalizeNote.mockImplementation(realFinalizeNote);
    listSubjectLabels.mockResolvedValue([{ id: "s-1", label: "Calculus" }]);
  });

  it("fetches existing subjects and passes them to finalizeNote", async () => {
    await POST(postRequest({ transcript: LECTURE }));

    expect(finalizeNote).toHaveBeenCalledWith(
      expect.objectContaining({ existingSubjects: ["Calculus"] }),
      expect.anything(),
    );
  });

  it("returns the full artifact set for educational content", async () => {
    const response = await POST(postRequest({ transcript: LECTURE }));

    expect(response.status).toBe(200);
    const { note } = await response.json();
    expect(note.title).toBeTruthy();
    expect(note.summary).toBeTruthy();
    expect(note.tags.length).toBeGreaterThan(0);
    expect(note.educational.isEducational).toBe(true);
    expect(note.studyGuide.sections.length).toBeGreaterThan(0);
    expect(note.flashcards.length).toBeGreaterThan(0);
    expect(note.errors).toEqual([]);
  });

  it("omits the study guide and flashcards for non-educational content", async () => {
    const response = await POST(postRequest({ transcript: JOURNAL }));

    const { note } = await response.json();
    expect(note.educational.isEducational).toBe(false);
    expect(note.studyGuide).toBeNull();
    expect(note.flashcards).toBeNull();
    expect(note.summary).toBeTruthy();
  });

  it("returns deduped to-dos", async () => {
    const response = await POST(
      postRequest({
        transcript: JOURNAL,
        todos: [
          { id: "t1", text: "Book the dentist", trigger: "i-should" },
          { id: "t2", text: "Book the dentist appointment for Thursday" },
          { id: "t3", text: "Renew the parking permit" },
        ],
      }),
    );

    const { note } = await response.json();
    expect(note.todos.map((todo: { text: string }) => todo.text)).toEqual([
      "Book the dentist appointment for Thursday",
      "Renew the parking permit",
    ]);
  });

  it("counts a dictated LaTeX block toward the educational gate", async () => {
    const borderline = `
      Let's work through the energy relation for a moment. The reason this
      matters is that mass and energy are interchangeable, which means a small
      mass carries an enormous amount of energy, because the speed of light is
      squared when you multiply it out.
    `;

    const response = await POST(
      postRequest({
        transcript: borderline,
        blocks: [{ id: "b1", kind: "latex", source: "E = mc^2" }],
      }),
    );

    const { note } = await response.json();
    expect(note.educational.signals).toContain("math-block");
    expect(note.educational.isEducational).toBe(true);
  });

  it("returns 401 when the request is not authenticated", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await POST(postRequest({ transcript: LECTURE }));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: "Please sign in to finish this note.",
    });
  });

  it("returns 400 for a malformed JSON body", async () => {
    const response = await POST(postRequest(null, "not json"));

    expect(response.status).toBe(400);
  });

  it.each([
    ["a missing transcript", {}],
    ["a non-string transcript", { transcript: 42 }],
    ["a null body", null],
  ])("returns 400 for %s", async (_label, body) => {
    const response = await POST(postRequest(body));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toHaveProperty("error");
  });

  it("returns 413 for an implausibly long transcript", async () => {
    const response = await POST(
      postRequest({ transcript: "word ".repeat(100_000) }),
    );

    expect(response.status).toBe(413);
  });

  it("handles an empty transcript without crashing", async () => {
    const response = await POST(postRequest({ transcript: "" }));

    expect(response.status).toBe(200);
    const { note } = await response.json();
    expect(note).toMatchObject({ title: null, summary: null, todos: [] });
  });

  it("ignores malformed blocks and to-dos instead of failing the pass", async () => {
    const response = await POST(
      postRequest({
        transcript: LECTURE,
        blocks: [
          null,
          "nope",
          { id: "b1", kind: "latex" },
          { kind: "latex", source: "E = mc^2" },
          { id: "b2", kind: "chart", points: [{ label: "Q1", value: "many" }] },
          { id: "b3", kind: "latex", source: "E = mc^2" },
        ],
        todos: [null, { text: "   " }, { text: 7 }, { text: "Call the bank" }],
      }),
    );

    expect(response.status).toBe(200);
    const { note } = await response.json();
    expect(note.todos.map((todo: { text: string }) => todo.text)).toEqual([
      "Call the bank",
    ]);
    expect(note.educational.signals).toContain("math-block");
  });

  it("returns 500 with a recoverable message when finalization throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    finalizeNote.mockRejectedValueOnce(new Error("boom"));

    const response = await POST(postRequest({ transcript: LECTURE }));

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: "We couldn't finish this note. Your transcript is safe — try again.",
    });
  });
});
