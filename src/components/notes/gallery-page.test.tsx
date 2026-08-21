import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import type { Folder, NoteSummary, SubjectOption } from "@/lib/notes/queries";

const notesGalleryMock = vi.fn((..._args: unknown[]) => <div data-testid="notes-gallery" />);
vi.mock("./gallery", () => ({
  NotesGallery: (...args: unknown[]) => notesGalleryMock(...args),
}));

import { GalleryPage } from "./gallery-page";

const FILTERS = {
  subjectId: null,
  durationBucket: null,
  recentlyEdited: false,
  unreadOnly: false,
};

describe("GalleryPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("passes initialNotes, folders, subjects, and filters through to NotesGallery", () => {
    const initialNotes: NoteSummary[] = [{ id: "n1" } as NoteSummary];
    const folders: Folder[] = [{ id: "f1", name: "Math" } as Folder];
    const subjects: SubjectOption[] = [{ id: "s1", label: "Math" } as SubjectOption];

    render(
      <GalleryPage
        initialNotes={initialNotes}
        folders={folders}
        subjects={subjects}
        filters={FILTERS}
      />,
    );

    expect(notesGalleryMock).toHaveBeenCalledWith(
      expect.objectContaining({ initialNotes, folders, subjects, filters: FILTERS }),
      undefined,
    );
  });

  it("onCreateFolder posts to /api/folders and returns the created folder", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ folder: { id: "f1", name: "Math" } }),
    });

    render(
      <GalleryPage initialNotes={[]} folders={[]} subjects={[]} filters={FILTERS} />,
    );
    const { onCreateFolder } = notesGalleryMock.mock.calls[0][0] as {
      onCreateFolder: (name: string) => Promise<Folder>;
    };

    const folder = await onCreateFolder("Math");

    expect(fetch).toHaveBeenCalledWith("/api/folders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Math" }),
    });
    expect(folder).toEqual({ id: "f1", name: "Math" });
  });

  it("onCreateFolder throws the server error message on failure", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Name taken" }),
    });

    render(
      <GalleryPage initialNotes={[]} folders={[]} subjects={[]} filters={FILTERS} />,
    );
    const { onCreateFolder } = notesGalleryMock.mock.calls[0][0] as {
      onCreateFolder: (name: string) => Promise<Folder>;
    };

    await expect(onCreateFolder("Math")).rejects.toThrow("Name taken");
  });

  it("deleteNote issues a DELETE request and resolves on success", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true });

    render(
      <GalleryPage initialNotes={[]} folders={[]} subjects={[]} filters={FILTERS} />,
    );
    const { deleteNote } = notesGalleryMock.mock.calls[0][0] as {
      deleteNote: (noteId: string) => Promise<void>;
    };

    await expect(deleteNote("note-1")).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith("/api/notes/note-1", { method: "DELETE" });
  });

  it("deleteNote throws the server error message on failure", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Cannot delete" }),
    });

    render(
      <GalleryPage initialNotes={[]} folders={[]} subjects={[]} filters={FILTERS} />,
    );
    const { deleteNote } = notesGalleryMock.mock.calls[0][0] as {
      deleteNote: (noteId: string) => Promise<void>;
    };

    await expect(deleteNote("note-1")).rejects.toThrow("Cannot delete");
  });

  it("deleteNote falls back to a generic message when the error body can't be parsed", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      json: async () => {
        throw new Error("bad json");
      },
    });

    render(
      <GalleryPage initialNotes={[]} folders={[]} subjects={[]} filters={FILTERS} />,
    );
    const { deleteNote } = notesGalleryMock.mock.calls[0][0] as {
      deleteNote: (noteId: string) => Promise<void>;
    };

    await expect(deleteNote("note-1")).rejects.toThrow("Could not delete note.");
  });
});
