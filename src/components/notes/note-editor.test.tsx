import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NoteEditor } from "./note-editor";
import type { NoteDetail } from "@/lib/notes/types";

const NOTE: NoteDetail = {
  id: "note-1",
  title: "The derivative",
  createdAt: "2026-08-10T12:00:00.000Z",
  updatedAt: "2026-08-10T12:00:00.000Z",
  durationSeconds: 125,
  audioUrl: null,
  folderId: null,
  tags: ["math"],
  blocks: [
    {
      id: "b1",
      type: "transcript",
      order: 0,
      timestampStart: 5,
      timestampEnd: 10,
      content: { text: "A derivative is a rate of change." },
    },
    {
      id: "b2",
      type: "todo",
      order: 1,
      timestampStart: null,
      timestampEnd: null,
      content: { items: [{ text: "Review the tangent line", done: false }] },
    },
  ],
};

describe("NoteEditor", () => {
  it("renders the note's blocks", () => {
    render(<NoteEditor note={NOTE} />);

    expect(screen.getByText(/a derivative is a rate of change/i)).toBeInTheDocument();
    expect(screen.getByText("Review the tangent line")).toBeInTheDocument();
    expect(screen.getByText("math")).toBeInTheDocument();
  });

  it("lets the user click a block to edit it, then saves on blur", async () => {
    const user = userEvent.setup();
    const onUpdateBlock = vi.fn(async () => {});
    render(<NoteEditor note={NOTE} onUpdateBlock={onUpdateBlock} />);

    await user.click(screen.getByText(/a derivative is a rate of change/i));
    const textarea = screen.getByRole("textbox");
    await user.clear(textarea);
    await user.type(textarea, "Edited transcript text.");
    await user.tab();

    await waitFor(() =>
      expect(onUpdateBlock).toHaveBeenCalledWith("b1", {
        text: "Edited transcript text.",
      }),
    );
  });

  it("renders the audio player gracefully with no audio_url", () => {
    render(<NoteEditor note={NOTE} />);

    expect(screen.getByTestId("audio-player-unavailable")).toBeInTheDocument();
    expect(screen.queryByTestId("audio-player")).not.toBeInTheDocument();
  });

  it("renders a working audio element once audio_url is populated", () => {
    render(<NoteEditor note={{ ...NOTE, audioUrl: "https://example.com/a.webm" }} />);

    expect(screen.getByTestId("audio-player")).toBeInTheDocument();
  });

  it("edits the title inline and saves it", async () => {
    const user = userEvent.setup();
    const onUpdateTitle = vi.fn(async () => {});
    render(<NoteEditor note={NOTE} onUpdateTitle={onUpdateTitle} />);

    await user.click(screen.getByRole("button", { name: /edit title/i }));
    const input = screen.getByLabelText(/note title/i);
    await user.clear(input);
    await user.type(input, "New title{Enter}");

    await waitFor(() => expect(onUpdateTitle).toHaveBeenCalledWith("New title"));
  });

  it("toggles a to-do's done state", async () => {
    const user = userEvent.setup();
    const onUpdateBlock = vi.fn(async () => {});
    render(<NoteEditor note={NOTE} onUpdateBlock={onUpdateBlock} />);

    await user.click(screen.getByRole("checkbox", { name: /review the tangent line/i }));

    await waitFor(() =>
      expect(onUpdateBlock).toHaveBeenCalledWith("b2", {
        items: [{ text: "Review the tangent line", done: true }],
      }),
    );
  });
});
