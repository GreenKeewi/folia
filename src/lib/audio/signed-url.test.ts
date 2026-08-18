import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AUDIO_SIGNED_URL_TTL_SECONDS,
  mintRecordingAudioUrl,
} from "./signed-url";

function storageStub(result: { data?: { signedUrl?: string }; error?: unknown }) {
  const createSignedUrl = vi.fn(async () => result);
  return {
    createSignedUrl,
    client: {
      storage: { from: vi.fn(() => ({ createSignedUrl })) },
    } as unknown as SupabaseClient,
  };
}

describe("mintRecordingAudioUrl", () => {
  it("signs a stored path for a short-lived playback URL", async () => {
    const { client, createSignedUrl } = storageStub({
      data: { signedUrl: "https://storage.example.com/signed?token=abc" },
    });

    const url = await mintRecordingAudioUrl(client, "user-1/abc.webm");

    expect(createSignedUrl).toHaveBeenCalledTimes(1);
    expect(createSignedUrl).toHaveBeenCalledWith(
      "user-1/abc.webm",
      AUDIO_SIGNED_URL_TTL_SECONDS,
    );
    expect(url).toBe("https://storage.example.com/signed?token=abc");
  });

  it("uses a 1-hour TTL (short-lived, revocable-by-expiry)", () => {
    expect(AUDIO_SIGNED_URL_TTL_SECONDS).toBe(60 * 60);
  });

  it("passes legacy full URLs through unchanged", async () => {
    const { client, createSignedUrl } = storageStub({ data: { signedUrl: "unused" } });
    const legacy =
      "https://project.supabase.co/storage/v1/object/sign/note-audio/user-1/old.webm?token=legacy";

    const url = await mintRecordingAudioUrl(client, legacy);

    expect(createSignedUrl).not.toHaveBeenCalled();
    expect(url).toBe(legacy);
  });

  it("returns null for a null audio_url (no audio state)", async () => {
    const { client, createSignedUrl } = storageStub({ data: { signedUrl: "unused" } });

    await expect(mintRecordingAudioUrl(client, null)).resolves.toBeNull();
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("degrades to null (not an error) when signing fails", async () => {
    const { client } = storageStub({ error: { message: "signing down" } });

    await expect(mintRecordingAudioUrl(client, "user-1/abc.webm")).resolves.toBeNull();
  });
});
