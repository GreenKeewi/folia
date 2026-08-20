import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const requestCreateDraftNote = vi.fn();
const requestUploadAudio = vi.fn();
vi.mock("@/lib/notes/client", () => ({
  requestCreateDraftNote: (...args: unknown[]) => requestCreateDraftNote(...args),
  requestUploadAudio: (...args: unknown[]) => requestUploadAudio(...args),
}));

import { Sidebar } from "./sidebar";

describe("Sidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a draft note and navigates into it in recording mode when New Note is clicked", async () => {
    requestCreateDraftNote.mockResolvedValue({ noteId: "note-1" });
    render(
      <Sidebar userEmail="a@b.com" collapsed={false} onToggleCollapsed={() => {}} />,
    );

    await userEvent.click(screen.getByRole("button", { name: /new note/i }));

    await waitFor(() => {
      expect(requestCreateDraftNote).toHaveBeenCalledOnce();
      expect(push).toHaveBeenCalledWith("/notes/note-1?record=1");
    });
  });

  it("keeps the New Note button enabled again after a failed create", async () => {
    requestCreateDraftNote.mockRejectedValue(new Error("boom"));
    render(
      <Sidebar userEmail="a@b.com" collapsed={false} onToggleCollapsed={() => {}} />,
    );

    const button = screen.getByRole("button", { name: /new note/i });
    await userEvent.click(button);

    await waitFor(() => {
      expect(push).not.toHaveBeenCalled();
      expect(button).not.toBeDisabled();
    });
  });

  it("links Settings to /settings and shows the user's email", () => {
    render(
      <Sidebar userEmail="a@b.com" collapsed={false} onToggleCollapsed={() => {}} />,
    );
    expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByText("a@b.com")).toBeInTheDocument();
  });

  it("calls onToggleCollapsed when the collapse button is clicked", async () => {
    const onToggleCollapsed = vi.fn();
    render(
      <Sidebar userEmail="a@b.com" collapsed={false} onToggleCollapsed={onToggleCollapsed} />,
    );
    await userEvent.click(screen.getByLabelText(/collapse sidebar/i));
    expect(onToggleCollapsed).toHaveBeenCalledOnce();
  });

  it("shows an Upload audio button beside New Note", () => {
    render(
      <Sidebar userEmail="a@b.com" collapsed={false} onToggleCollapsed={() => {}} />,
    );
    expect(screen.getByRole("button", { name: /upload audio/i })).toBeInTheDocument();
  });

  it("keeps New Note and Settings accessible when collapsed", () => {
    render(
      <Sidebar userEmail="a@b.com" collapsed={true} onToggleCollapsed={() => {}} />,
    );
    expect(screen.getByRole("button", { name: /new note/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute(
      "href",
      "/settings",
    );
  });
});
