import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NoteEditor } from "./note-editor";
import type { NoteDetail } from "@/lib/notes/types";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/notes/note-1",
}));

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
  beforeEach(() => {
    push.mockClear();
  });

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

  it("highlights the transcript segment matching audio playback position", () => {
    const twoSegmentNote: NoteDetail = {
      ...NOTE,
      audioUrl: "https://example.com/a.webm",
      blocks: [
        NOTE.blocks[0],
        {
          id: "b3",
          type: "transcript",
          order: 1,
          timestampStart: 12,
          timestampEnd: 20,
          content: { text: "The tangent line touches the curve at one point." },
        },
        NOTE.blocks[1],
      ],
    };
    render(<NoteEditor note={twoSegmentNote} />);

    const audio = screen.getByTestId("audio-player") as HTMLAudioElement;
    const firstSegment = screen.getByTestId("transcript-segment-b1");
    const secondSegment = screen.getByTestId("transcript-segment-b3");

    expect(firstSegment).toHaveAttribute("aria-current", "false");
    expect(secondSegment).toHaveAttribute("aria-current", "false");

    Object.defineProperty(audio, "currentTime", { value: 6, configurable: true });
    fireEvent.timeUpdate(audio);

    expect(firstSegment).toHaveAttribute("aria-current", "true");
    expect(secondSegment).toHaveAttribute("aria-current", "false");

    Object.defineProperty(audio, "currentTime", { value: 15, configurable: true });
    fireEvent.timeUpdate(audio);

    expect(firstSegment).toHaveAttribute("aria-current", "false");
    expect(secondSegment).toHaveAttribute("aria-current", "true");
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

  it("hides the delete affordance entirely when no delete transport is wired", () => {
    render(<NoteEditor note={NOTE} />);

    expect(
      screen.queryByRole("button", { name: /delete note/i }),
    ).not.toBeInTheDocument();
  });

  it("deletes the note after a two-step confirm and routes back to /notes", async () => {
    const user = userEvent.setup();
    const onDeleteNote = vi.fn(async () => {});
    render(<NoteEditor note={NOTE} onDeleteNote={onDeleteNote} />);

    await user.click(screen.getByRole("button", { name: /delete note/i }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(onDeleteNote).toHaveBeenCalledOnce());
    await waitFor(() => expect(push).toHaveBeenCalledWith("/notes"));
  });

  it("does not call the transport when the user cancels the armed state", async () => {
    const user = userEvent.setup();
    const onDeleteNote = vi.fn(async () => {});
    render(<NoteEditor note={NOTE} onDeleteNote={onDeleteNote} />);

    await user.click(screen.getByRole("button", { name: /delete note/i }));
    await user.click(screen.getByRole("button", { name: /cancel delete/i }));

    expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    expect(onDeleteNote).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows an error and stays on the page when the server rejects the delete", async () => {
    const user = userEvent.setup();
    const onDeleteNote = vi.fn(async () => {
      throw new Error("nope");
    });
    render(<NoteEditor note={NOTE} onDeleteNote={onDeleteNote} />);

    await user.click(screen.getByRole("button", { name: /delete note/i }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByText(/couldn.t delete this note/i)).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    // The note content is still on screen — the page did not pretend to succeed.
    expect(screen.getByText(/a derivative is a rate of change/i)).toBeInTheDocument();
  });
});
