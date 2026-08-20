import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

const createSignedUrl = vi.fn();
const upload = vi.fn();
const getUser = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: (): SupabaseClient =>
    ({
      auth: { getUser },
      storage: {
        from: vi.fn(() => ({ upload, createSignedUrl })),
      },
    }) as unknown as SupabaseClient,
}));

import {
  MAX_RECORDING_BYTES,
  uploadRecordingAudio,
} from "./upload";

describe("uploadRecordingAudio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({
      data: { user: { id: "user-1" } },
    });
    upload.mockResolvedValue({ data: { path: "ok" }, error: null });
  });

  it("returns the object's storage path, not a signed URL", async () => {
    const blob = new Blob(["audio-bytes"], { type: "audio/webm" });

    const result = await uploadRecordingAudio(blob);

    // Path shape: <uid>/<uuid>.webm — never a credential.
    expect(result).toMatchObject({ path: expect.stringMatching(/^user-1\/[0-9a-f-]{36}\.webm$/) });
    expect(createSignedUrl).not.toHaveBeenCalled();
    expect(upload).toHaveBeenCalledWith(
      expect.stringMatching(/^user-1\//),
      blob,
      { contentType: "audio/webm" },
    );
  });

  it("skips upload (too-large) instead of attempting a doomed 50MB+ upload", async () => {
    const huge = new Blob([new Uint8Array(MAX_RECORDING_BYTES + 1)]);

    const result = await uploadRecordingAudio(huge);

    expect(result).toEqual({ skipped: "too-large" });
    expect(upload).not.toHaveBeenCalled();
  });

  it("returns null for an empty blob", async () => {
    expect(await uploadRecordingAudio(new Blob())).toBeNull();
    expect(upload).not.toHaveBeenCalled();
  });

  it("returns null when the user's session is gone", async () => {
    getUser.mockResolvedValue({ data: { user: null } });

    expect(
      await uploadRecordingAudio(new Blob(["x"], { type: "audio/webm" })),
    ).toBeNull();
  });

  it("returns null when the storage upload fails", async () => {
    upload.mockResolvedValue({ data: null, error: { message: "boom" } });

    expect(
      await uploadRecordingAudio(new Blob(["x"], { type: "audio/webm" })),
    ).toBeNull();
  });
});
