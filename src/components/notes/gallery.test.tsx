import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotesGallery } from "./gallery";
import type { NoteSummary } from "@/lib/notes/queries";

const push = vi.fn();
const requestCreateDraftNoteMock = vi.fn(async (..._args: unknown[]) => ({
  noteId: "note-draft",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("@/lib/notes/client", () => ({
  requestCreateDraftNote: (...args: unknown[]) => requestCreateDraftNoteMock(...args),
  requestUploadAudio: vi.fn(),
}));

const NOTE: NoteSummary = {
  id: "note-1",
  title: "The derivative",
  createdAt: "2026-08-10T12:00:00.000Z",
  durationSeconds: 300,
  folderId: null,
  archivedAt: null,
  snippet: "A derivative is the instantaneous rate of change.",
};

const NO_FILTERS = {
  subjectId: null,
  durationBucket: null,
  recentlyEdited: false,
  unreadOnly: false,
} as const;

describe("NotesGallery", () => {
  beforeEach(() => {
    push.mockClear();
    requestCreateDraftNoteMock.mockClear();
  });

  it("renders notes with title, snippet, and date", () => {
    render(
      <NotesGallery initialNotes={[NOTE]} folders={[]} subjects={[]} filters={NO_FILTERS} />,
    );

    expect(screen.getByText("The derivative")).toBeInTheDocument();
    expect(
      screen.getByText(/instantaneous rate of change/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /the derivative/i })).toHaveAttribute(
      "href",
      "/notes/note-1",
    );
  });

  it("shows a warm empty state when there are no notes", () => {
    render(
      <NotesGallery initialNotes={[]} folders={[]} subjects={[]} filters={NO_FILTERS} />,
    );

    expect(screen.getByText(/no notes yet/i)).toBeInTheDocument();
  });

  it("always has a one-click + New note button that creates a draft and navigates into recording mode", async () => {
    const user = userEvent.setup();
    render(
      <NotesGallery initialNotes={[NOTE]} folders={[]} subjects={[]} filters={NO_FILTERS} />,
    );

    await user.click(screen.getByRole("button", { name: /new note/i }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/notes/note-draft?record=1"),
    );
  });

  it("shows an Upload audio button beside New note", () => {
    render(
      <NotesGallery initialNotes={[NOTE]} folders={[]} subjects={[]} filters={NO_FILTERS} />,
    );
    expect(screen.getByRole("button", { name: /upload audio/i })).toBeInTheDocument();
  });

  it("triggers a search query as the user types", async () => {
    const user = userEvent.setup();
    const fetchNotes = vi.fn(async () => [NOTE]);
    render(
      <NotesGallery
        initialNotes={[NOTE]}
        folders={[]}
        subjects={[]}
        filters={NO_FILTERS}
        fetchNotes={fetchNotes}
      />,
    );

    await user.type(screen.getByLabelText(/search notes/i), "tides");

    await waitFor(
      () =>
        expect(fetchNotes).toHaveBeenCalledWith({
          folderId: null,
          search: "tides",
          filters: NO_FILTERS,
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
        subjects={[]}
        filters={NO_FILTERS}
        fetchNotes={fetchNotes}
      />,
    );

    await user.type(screen.getByLabelText(/search notes/i), "xyz");

    expect(await screen.findByText(/no notes match that search/i)).toBeInTheDocument();
  });

  it("hides the delete affordance entirely when no delete transport is wired", () => {
    render(
      <NotesGallery initialNotes={[NOTE]} folders={[]} subjects={[]} filters={NO_FILTERS} />,
    );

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
        subjects={[]}
        filters={NO_FILTERS}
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
        subjects={[]}
        filters={NO_FILTERS}
        deleteNote={deleteNote}
      />,
    );

    await user.click(screen.getByRole("button", { name: /delete note/i }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByText(/delete failed/i)).toBeInTheDocument();
    expect(screen.getByText("The derivative")).toBeInTheDocument();
  });

  it("sends the active filters on the debounced fetch", async () => {
    const fetchNotes = vi.fn().mockResolvedValue([]);
    render(
      <NotesGallery
        initialNotes={[]}
        folders={[]}
        subjects={[{ id: "s-1", label: "Calculus" }]}
        filters={NO_FILTERS}
        fetchNotes={fetchNotes}
      />,
    );

    await userEvent.selectOptions(screen.getByLabelText(/subject/i), "s-1");
    await waitFor(() =>
      expect(fetchNotes).toHaveBeenCalledWith(
        expect.objectContaining({ filters: expect.objectContaining({ subjectId: "s-1" }) }),
      ),
    );
  });

  it("shows a filter-specific empty state when a filter matches nothing", () => {
    render(
      <NotesGallery
        initialNotes={[]}
        folders={[]}
        subjects={[]}
        filters={{ ...NO_FILTERS, subjectId: "s-1" }}
      />,
    );
    expect(
      screen.getByText(/no notes match the selected filters/i),
    ).toBeInTheDocument();
  });
});
