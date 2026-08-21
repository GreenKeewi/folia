import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
}));

import { POST } from "./route";

const ORIGINAL_ENV = { ...process.env };

function requestWithForm(form: FormData): Request {
  // jsdom overrides globalThis.Blob while Request/FormData stay Node's
  // built-ins, so a real multipart round-trip via `new Request({ body: form })`
  // yields File instances from a different Blob realm than the one route.ts
  // checks `instanceof Blob` against. Bypass the encode/decode entirely and
  // hand the route the FormData it would have parsed.
  return { formData: async () => form } as unknown as Request;
}

describe("POST /api/stt/transcribe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    process.env = { ...ORIGINAL_ENV };
    process.env.GROQ_API_KEY = "free-key";
    process.env.GROQ_PAID_API_KEY = "paid-key";
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await POST(requestWithForm(new FormData()));

    expect(response.status).toBe(401);
  });

  it("returns 400 when the audio chunk is missing", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    const response = await POST(requestWithForm(new FormData()));

    expect(response.status).toBe(400);
  });

  it("returns 503 when the free tier has no configured key", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    delete process.env.GROQ_API_KEY;
    const form = new FormData();
    form.set("file", new Blob(["audio"]), "chunk.webm");

    const response = await POST(requestWithForm(form));

    expect(response.status).toBe(503);
  });

  it("transcribes using the free tier by default", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ text: "hello world" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const form = new FormData();
    form.set("file", new Blob(["audio"]), "chunk.webm");

    const response = await POST(requestWithForm(form));

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.groq.com/openai/v1/audio/transcriptions",
      expect.objectContaining({
        method: "POST",
        headers: { Authorization: "Bearer free-key" },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: "hello world" });
  });

  it("uses the paid tier key when tier=paid is requested", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ text: "hi" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const form = new FormData();
    form.set("file", new Blob(["audio"]), "chunk.webm");
    form.set("tier", "paid");

    await POST(requestWithForm(form));

    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: { Authorization: "Bearer paid-key" },
      }),
    );
  });

  it("falls back to the free key when paid tier has no dedicated key", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    delete process.env.GROQ_PAID_API_KEY;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ text: "hi" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const form = new FormData();
    form.set("file", new Blob(["audio"]), "chunk.webm");
    form.set("tier", "paid");

    await POST(requestWithForm(form));

    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: { Authorization: "Bearer free-key" },
      }),
    );
  });

  it("passes the language through when provided", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ text: "bonjour" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const form = new FormData();
    form.set("file", new Blob(["audio"]), "chunk.webm");
    form.set("language", "fr");

    await POST(requestWithForm(form));

    const upstreamForm = fetchMock.mock.calls[0][1].body as FormData;
    expect(upstreamForm.get("language")).toBe("fr");
  });

  it("returns an empty string when Groq omits text", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }),
    );
    const form = new FormData();
    form.set("file", new Blob(["audio"]), "chunk.webm");

    const response = await POST(requestWithForm(form));

    expect(await response.json()).toEqual({ text: "" });
  });

  it("passes through the upstream status code on failure", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 429 }),
    );
    const form = new FormData();
    form.set("file", new Blob(["audio"]), "chunk.webm");

    const response = await POST(requestWithForm(form));

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "Transcription failed" });
  });
});
