import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotesGallery } from "./gallery";
import type { NoteSummary } from "@/lib/notes/queries";

const NOTE: NoteSummary = {
  id: "note-1",
  title: "The derivative",
  createdAt: "2026-08-10T12:00:00.000Z",
  durationSeconds: 300,
  folderId: null,
  snippet: "A derivative is the instantaneous rate of change.",
  tags: ["math", "calculus"],
};

describe("NotesGallery", () => {
  it("renders notes with title, snippet, date and tags", () => {
    render(<NotesGallery initialNotes={[NOTE]} folders={[]} selectedTags={[]} />);

    expect(screen.getByText("The derivative")).toBeInTheDocument();
    expect(
      screen.getByText(/instantaneous rate of change/i),
    ).toBeInTheDocument();
    expect(screen.getByText("math")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /the derivative/i })).toHaveAttribute(
      "href",
      "/notes/note-1",
    );
  });

  it("shows a warm empty state when there are no notes", () => {
    render(<NotesGallery initialNotes={[]} folders={[]} selectedTags={[]} />);

    expect(screen.getByText(/no notes yet/i)).toBeInTheDocument();
  });

  it("always has a one-click + New note link to /record", () => {
    render(<NotesGallery initialNotes={[NOTE]} folders={[]} selectedTags={[]} />);

    expect(screen.getByRole("link", { name: /new note/i })).toHaveAttribute(
      "href",
      "/record",
    );
  });

  it("triggers a search query as the user types", async () => {
    const user = userEvent.setup();
    const fetchNotes = vi.fn(async () => [NOTE]);
    render(
      <NotesGallery
        initialNotes={[NOTE]}
        folders={[]}
        selectedTags={[]}
        fetchNotes={fetchNotes}
      />,
    );

    await user.type(screen.getByLabelText(/search notes/i), "tides");

    await waitFor(
      () =>
        expect(fetchNotes).toHaveBeenCalledWith({
          folderId: null,
          search: "tides",
          tags: [],
        }),
      { timeout: 2000 },
    );
  });

  it("shows a no-results message distinct from the first-time empty state", async () => {
    const user = userEvent.setup();
    const fetchNotes = vi.fn(async () => []);
    render(
      <NotesGallery
        initialNotes={[NOTE]}
        folders={[]}
        selectedTags={[]}
        fetchNotes={fetchNotes}
      />,
    );

    await user.type(screen.getByLabelText(/search notes/i), "xyz");

    expect(await screen.findByText(/no notes match that search/i)).toBeInTheDocument();
  });

  it("hides the delete affordance entirely when no delete transport is wired", () => {
    render(<NotesGallery initialNotes={[NOTE]} folders={[]} selectedTags={[]} />);

    expect(
      screen.queryByRole("button", { name: /delete note/i }),
    ).not.toBeInTheDocument();
  });

  it("deletes a note after a two-step confirm", async () => {
    const user = userEvent.setup();
    const deleteNote = vi.fn(async () => undefined);
    render(
      <NotesGallery
        initialNotes={[NOTE]}
        folders={[]}
        selectedTags={[]}
        deleteNote={deleteNote}
      />,
    );

    await user.click(screen.getByRole("button", { name: /delete note/i }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(deleteNote).toHaveBeenCalledWith("note-1"));
    expect(screen.queryByText("The derivative")).not.toBeInTheDocument();
  });

  it("restores the card when the server rejects the delete", async () => {
    const user = userEvent.setup();
    const deleteNote = vi.fn(async () => {
      throw new Error("nope");
    });
    render(
      <NotesGallery
        initialNotes={[NOTE]}
        folders={[]}
        selectedTags={[]}
        deleteNote={deleteNote}
      />,
    );

    await user.click(screen.getByRole("button", { name: /delete note/i }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByText(/delete failed/i)).toBeInTheDocument();
    expect(screen.getByText("The derivative")).toBeInTheDocument();
  });

  it("sends selected tags as repeated tag params on the initial debounced fetch", async () => {
    const fetchNotes = vi.fn().mockResolvedValue([]);
    render(
      <NotesGallery
        initialNotes={[]}
        folders={[]}
        selectedTags={["biology"]}
        fetchNotes={fetchNotes}
      />,
    );

    const search = screen.getByLabelText(/search/i);
    await userEvent.type(search, "x");
    await waitFor(() =>
      expect(fetchNotes).toHaveBeenCalledWith(
        expect.objectContaining({ tags: ["biology"] }),
      ),
    );
  });

  it("shows a tag-specific empty state when a tag filter matches nothing", () => {
    render(
      <NotesGallery
        initialNotes={[]}
        folders={[]}
        selectedTags={["nonexistent-tag"]}
      />,
    );
    expect(
      screen.getByText(/no notes match the selected tags/i),
    ).toBeInTheDocument();
  });
});
