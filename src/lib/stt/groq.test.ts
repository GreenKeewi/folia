import { describe, expect, it, vi } from "vitest";
import { createGroqProvider } from "./groq";
import type { SttError } from "./types";

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

const chunk = () => new Blob(["audio"], { type: "audio/webm" });

describe("createGroqProvider", () => {
  it("names the provider by tier", () => {
    expect(createGroqProvider({ tier: "free" }).name).toBe("groq-free");
    expect(createGroqProvider({ tier: "paid" }).name).toBe("groq-paid");
  });

  it("posts the chunk as multipart form data and emits the transcript as final", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ text: " hello there " }));
    const onFinal = vi.fn();

    const session = await createGroqProvider({
      tier: "free",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    }).start({ onFinal });
    await session.sendAudio(chunk());

    expect(onFinal).toHaveBeenCalledWith("hello there");

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/stt/transcribe");
    expect(init.method).toBe("POST");
    const form = init.body as FormData;
    expect(form.get("model")).toBe("whisper-large-v3-turbo");
    expect(form.get("tier")).toBe("free");
    expect(form.get("file")).toBeInstanceOf(Blob);
  });

  it("ignores empty transcripts so silence adds no blocks", async () => {
    const onFinal = vi.fn();
    const session = await createGroqProvider({
      tier: "free",
      fetchImpl: (async () => jsonResponse({ text: "   " })) as typeof fetch,
    }).start({ onFinal });

    await session.sendAudio(chunk());

    expect(onFinal).not.toHaveBeenCalled();
  });

  it.each([
    [429, "rate-limited"],
    [402, "quota-exhausted"],
    [503, "unavailable"],
    [400, "fatal"],
  ])("maps HTTP %i to a %s failure", async (status, kind) => {
    const session = await createGroqProvider({
      tier: "free",
      fetchImpl: (async () => jsonResponse({}, status)) as typeof fetch,
    }).start({});

    await expect(session.sendAudio(chunk())).rejects.toMatchObject({ kind });
  });

  it("marks a 429 as recoverable so the chain advances to the paid tier", async () => {
    const session = await createGroqProvider({
      tier: "free",
      fetchImpl: (async () => jsonResponse({}, 429)) as typeof fetch,
    }).start({});

    const error = await session
      .sendAudio(chunk())
      .then(() => null)
      .catch((e: SttError) => e);
    expect(error?.isRecoverable).toBe(true);
  });

  it("stops sending audio after stop", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ text: "hi" }));
    const session = await createGroqProvider({
      tier: "paid",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    }).start({});

    await session.stop();
    await session.sendAudio(chunk());

    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
