import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

import { UploadAudioButton } from "./upload-audio-button";

function renderButton(requestUpload = vi.fn()) {
  render(
    <UploadAudioButton requestUpload={requestUpload}>
      {({ uploading, onClick }) => (
        <button type="button" onClick={onClick} disabled={uploading}>
          {uploading ? "Uploading…" : "Upload audio"}
        </button>
      )}
    </UploadAudioButton>,
  );
  return screen.getByRole("button", { name: /upload audio|uploading/i });
}

function mp3File(name = "lecture.mp3", size = 1024) {
  const file = new File([new Uint8Array(size)], name, { type: "audio/mpeg" });
  return file;
}

describe("UploadAudioButton", () => {
  beforeEach(() => {
    push.mockClear();
  });

  it("uploads the selected file and navigates into the created note", async () => {
    const requestUpload = vi.fn().mockResolvedValue({ noteId: "note-42" });
    renderButton(requestUpload);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, mp3File());

    await waitFor(() => {
      expect(requestUpload).toHaveBeenCalledOnce();
      expect(push).toHaveBeenCalledWith("/notes/note-42");
    });
  });

  it("shows a clear error and does not upload for an unsupported file type", async () => {
    const requestUpload = vi.fn();
    renderButton(requestUpload);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const badFile = new File([new Uint8Array(10)], "video.mov", { type: "video/quicktime" });
    await userEvent.upload(input, badFile);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/mp3|m4a|wav|webm|ogg/i);
    });
    expect(requestUpload).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows the upload's error message and re-enables the button on failure", async () => {
    const requestUpload = vi.fn().mockRejectedValue(new Error("Storage is unavailable."));
    const button = renderButton(requestUpload);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, mp3File());

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Storage is unavailable.");
      expect(button).not.toBeDisabled();
    });
    expect(push).not.toHaveBeenCalled();
  });
});
