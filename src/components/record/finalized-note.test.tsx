import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FinalizedNoteView } from "./finalized-note";
import type { FinalizedNote } from "@/lib/finalize/types";

const BASE_NOTE: FinalizedNote = {
  title: "Derivatives",
  summary: "A summary of the lecture.",
  tags: [],
  subject: "Math",
  todos: [],
  educational: { isEducational: true, score: 1, signals: [], counterSignals: [] },
  studyGuide: null,
  flashcards: null,
  errors: [],
};

describe("FinalizedNoteView", () => {
  it("renders nothing when status is idle", () => {
    const { container } = render(
      <FinalizedNoteView status="idle" note={null} error={null} onRetry={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows a running message while finalization is in progress", () => {
    render(
      <FinalizedNoteView status="running" note={null} error={null} onRetry={vi.fn()} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Finishing this note…");
  });

  it("shows the error message and a retry button on error", async () => {
    const onRetry = vi.fn();
    render(
      <FinalizedNoteView
        status="error"
        note={null}
        error="Network failed"
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Network failed");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows a default error message when error is null", () => {
    render(
      <FinalizedNoteView status="error" note={null} error={null} onRetry={vi.fn()} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn't finish this note/i);
  });

  it("renders nothing when status is done but note is null", () => {
    const { container } = render(
      <FinalizedNoteView status="done" note={null} error={null} onRetry={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders title and summary when present", () => {
    render(
      <FinalizedNoteView status="done" note={BASE_NOTE} error={null} onRetry={vi.fn()} />,
    );
    expect(screen.getByText("Derivatives")).toBeInTheDocument();
    expect(screen.getByText("A summary of the lecture.")).toBeInTheDocument();
  });

  it("renders the to-do list when todos are present", () => {
    render(
      <FinalizedNoteView
        status="done"
        note={{
          ...BASE_NOTE,
          todos: [
            { text: "Read chapter 3", done: false, mergedFrom: [] },
            { text: "Submit homework", done: true, mergedFrom: [] },
          ],
        }}
        error={null}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText("To-dos")).toBeInTheDocument();
    expect(screen.getByText("Read chapter 3")).toBeInTheDocument();
    expect(screen.getByText("Submit homework")).toBeInTheDocument();
  });

  it("omits the to-do section when there are no todos", () => {
    render(
      <FinalizedNoteView status="done" note={BASE_NOTE} error={null} onRetry={vi.fn()} />,
    );
    expect(screen.queryByText("To-dos")).not.toBeInTheDocument();
  });

  it("renders the study guide sections and points", () => {
    render(
      <FinalizedNoteView
        status="done"
        note={{
          ...BASE_NOTE,
          studyGuide: {
            sections: [{ heading: "Intro", points: ["Point one", "Point two"] }],
          },
        }}
        error={null}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText("Study guide")).toBeInTheDocument();
    expect(screen.getByText("Intro")).toBeInTheDocument();
    expect(screen.getByText("Point one")).toBeInTheDocument();
    expect(screen.getByText("Point two")).toBeInTheDocument();
  });

  it("renders flashcards front and back", () => {
    render(
      <FinalizedNoteView
        status="done"
        note={{
          ...BASE_NOTE,
          flashcards: [{ front: "What is a derivative?", back: "Rate of change" }],
        }}
        error={null}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText("Flashcards")).toBeInTheDocument();
    expect(screen.getByText("What is a derivative?")).toBeInTheDocument();
    expect(screen.getByText("Rate of change")).toBeInTheDocument();
  });

  it("omits the flashcards section when the array is empty", () => {
    render(
      <FinalizedNoteView
        status="done"
        note={{ ...BASE_NOTE, flashcards: [] }}
        error={null}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.queryByText("Flashcards")).not.toBeInTheDocument();
  });

  it("surfaces partial-failure errors with labeled artifacts and a retry button", async () => {
    const onRetry = vi.fn();
    render(
      <FinalizedNoteView
        status="done"
        note={{
          ...BASE_NOTE,
          errors: [
            { artifact: "studyGuide", message: "failed" },
            { artifact: "flashcards", message: "failed" },
          ],
        }}
        error={null}
        onRetry={onRetry}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("the study guide, the flashcards");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
