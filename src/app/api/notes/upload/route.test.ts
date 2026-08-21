import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

const createProcessingNote = vi.fn();
const deleteNote = vi.fn();
const setNoteAudioPath = vi.fn();
const listSubjectLabels = vi.fn();
const markNoteProcessingFailed = vi.fn();

vi.mock("@/lib/notes/queries", () => ({
  createProcessingNote: (...args: unknown[]) => createProcessingNote(...args),
  deleteNote: (...args: unknown[]) => deleteNote(...args),
  setNoteAudioPath: (...args: unknown[]) => setNoteAudioPath(...args),
  listSubjectLabels: (...args: unknown[]) => listSubjectLabels(...args),
  markNoteProcessingFailed: (...args: unknown[]) => markNoteProcessingFailed(...args),
}));

const saveFinalizedNote = vi.fn();
vi.mock("@/lib/notes/save", () => {
  class SaveNoteError extends Error {}
  return {
    saveFinalizedNote: (...args: unknown[]) => saveFinalizedNote(...args),
    SaveNoteError,
  };
});

const finalizeNote = vi.fn();
vi.mock("@/lib/finalize", () => ({
  finalizeNote: (...args: unknown[]) => finalizeNote(...args),
}));

vi.mock("@/lib/finalize/llm", () => ({
  resolveFinalizeOverrides: () => ({}),
}));

const transcribeAudioFile = vi.fn();
vi.mock("@/lib/stt/transcribe-file", () => ({
  transcribeAudioFile: (...args: unknown[]) => transcribeAudioFile(...args),
}));

// `after` runs its callback immediately in tests so the background job's
// effects can be asserted without waiting on the real Next.js lifecycle.
vi.mock("next/server", () => ({
  after: (callback: () => unknown) => {
    void callback();
  },
}));

import { POST } from "./route";

function uploadRequest(file: File | null) {
  const form = new FormData();
  if (file) form.append("file", file);
  return new Request("http://localhost/api/notes/upload", {
    method: "POST",
    body: form,
  });
}

function mp3File(name = "lecture.mp3", size = 1024) {
  return new File([new Uint8Array(size)], name, { type: "audio/mpeg" });
}

function makeSupabase(overrides: { uploadError?: unknown } = {}) {
  const upload = vi.fn().mockResolvedValue({ error: overrides.uploadError ?? null });
  const from = vi.fn(() => ({ upload }));
  return { storage: { from }, __upload: upload };
}

describe("POST /api/notes/upload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await POST(uploadRequest(mp3File()));

    expect(response.status).toBe(401);
    expect(createProcessingNote).not.toHaveBeenCalled();
  });

  it("returns 400 when no file is attached", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    const response = await POST(uploadRequest(null));

    expect(response.status).toBe(400);
  });

  it("rejects an unsupported file type without creating a note", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const badFile = new File([new Uint8Array(10)], "video.mov", { type: "video/quicktime" });

    const response = await POST(uploadRequest(badFile));

    expect(response.status).toBe(415);
    const body = await response.json();
    expect(body.error).toMatch(/mp3|m4a|wav|webm|ogg/i);
    expect(createProcessingNote).not.toHaveBeenCalled();
  });

  it("rejects a file over the size cap without creating a note", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const hugeFile = mp3File("huge.mp3", 501 * 1024 * 1024);
    // jsdom's multipart FormData parsing is lossy for large payloads (it
    // loses the real size/name on the request.formData() round trip), so
    // stub formData() directly rather than serializing through Request.
    const request = {
      formData: async () => {
        const form = new FormData();
        form.set("file", hugeFile);
        return form;
      },
    } as unknown as Request;

    const response = await POST(request);

    expect(response.status).toBe(413);
    expect(createProcessingNote).not.toHaveBeenCalled();
  });

  it("rejects an oversized Content-Length before parsing the body", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const formData = vi.fn();
    const request = {
      headers: new Headers({ "content-length": String(502 * 1024 * 1024) }),
      formData,
    } as unknown as Request;

    const response = await POST(request);

    expect(response.status).toBe(413);
    const body = await response.json();
    expect(body.error).toMatch(/too large/i);
    // The whole point: the body must never be buffered.
    expect(formData).not.toHaveBeenCalled();
    expect(createProcessingNote).not.toHaveBeenCalled();
  });

  it("proceeds to body parsing when Content-Length is absent or invalid", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const supabase = makeSupabase();
    createServerSupabaseClient.mockResolvedValue(supabase);
    createProcessingNote.mockResolvedValue({ id: "note-1" });
    setNoteAudioPath.mockResolvedValue(undefined);
    transcribeAudioFile.mockResolvedValue("Hello, this is the transcript.");
    listSubjectLabels.mockResolvedValue([]);
    finalizeNote.mockResolvedValue({ title: "Lecture", summary: "s", tags: [], todos: [] });
    saveFinalizedNote.mockResolvedValue({ noteId: "note-1", warnings: [] });
    (supabase as unknown as { from: unknown }).from = vi.fn(() => ({
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
    }));

    // Chunked uploads send no Content-Length; missing/garbage headers must
    // not block a legitimate upload.
    for (const headers of [
      new Headers(),
      new Headers({ "content-length": "not-a-number" }),
    ]) {
      const request = {
        headers,
        formData: async () => {
          const form = new FormData();
          form.set("file", mp3File());
          return form;
        },
      } as unknown as Request;

      const response = await POST(request);

      expect(response.status).toBe(200);
    }
  });

  it("creates a processing note, uploads to storage, and transcribes/finalizes/saves in the background", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const supabase = makeSupabase();
    createServerSupabaseClient.mockResolvedValue(supabase);
    createProcessingNote.mockResolvedValue({ id: "note-1" });
    setNoteAudioPath.mockResolvedValue(undefined);
    transcribeAudioFile.mockResolvedValue("Hello, this is the transcript.");
    listSubjectLabels.mockResolvedValue([]);
    finalizeNote.mockResolvedValue({ title: "Lecture", summary: "s", tags: [], todos: [] });
    saveFinalizedNote.mockResolvedValue({ noteId: "note-1", warnings: [] });
    (supabase as unknown as { from: unknown }).from = vi.fn(() => ({
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
    }));

    const response = await POST(uploadRequest(mp3File()));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ noteId: "note-1" });
    // jsdom's real multipart Request/FormData round trip loses the original
    // filename (comes back as "blob") even for small files — see the
    // size-cap test's comment above — so only assert the third arg is a
    // string placeholder title, not its exact derived value.
    expect(createProcessingNote).toHaveBeenCalledWith(
      supabase,
      "user-1",
      expect.any(String),
      null,
    );
    expect(supabase.__upload).toHaveBeenCalled();
    expect(setNoteAudioPath).toHaveBeenCalledWith(supabase, "note-1", expect.stringContaining("user-1/"));
    expect(transcribeAudioFile).toHaveBeenCalled();
    expect(finalizeNote).toHaveBeenCalledWith(
      expect.objectContaining({ transcript: "Hello, this is the transcript." }),
      {},
    );
    expect(saveFinalizedNote).toHaveBeenCalledWith(
      supabase,
      expect.objectContaining({ userId: "user-1", noteId: "note-1" }),
    );
  });

  it("passes a client-measured durationSeconds field through to createProcessingNote", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const supabase = makeSupabase();
    createServerSupabaseClient.mockResolvedValue(supabase);
    createProcessingNote.mockResolvedValue({ id: "note-1" });
    setNoteAudioPath.mockResolvedValue(undefined);
    transcribeAudioFile.mockResolvedValue("Hello, this is the transcript.");
    listSubjectLabels.mockResolvedValue([]);
    finalizeNote.mockResolvedValue({ title: "Lecture", summary: "s", tags: [], todos: [] });
    saveFinalizedNote.mockResolvedValue({ noteId: "note-1", warnings: [] });
    (supabase as unknown as { from: unknown }).from = vi.fn(() => ({
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
    }));

    const form = new FormData();
    form.append("file", mp3File());
    form.append("durationSeconds", "960.7");
    const request = new Request("http://localhost/api/notes/upload", {
      method: "POST",
      body: form,
    });

    await POST(request);

    expect(createProcessingNote).toHaveBeenCalledWith(supabase, "user-1", expect.any(String), 961);
  });

  it("ignores a garbage durationSeconds field rather than erroring", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const supabase = makeSupabase();
    createServerSupabaseClient.mockResolvedValue(supabase);
    createProcessingNote.mockResolvedValue({ id: "note-1" });
    setNoteAudioPath.mockResolvedValue(undefined);
    transcribeAudioFile.mockResolvedValue("Hello, this is the transcript.");
    listSubjectLabels.mockResolvedValue([]);
    finalizeNote.mockResolvedValue({ title: "Lecture", summary: "s", tags: [], todos: [] });
    saveFinalizedNote.mockResolvedValue({ noteId: "note-1", warnings: [] });
    (supabase as unknown as { from: unknown }).from = vi.fn(() => ({
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
    }));

    const form = new FormData();
    form.append("file", mp3File());
    form.append("durationSeconds", "not-a-number");
    const request = new Request("http://localhost/api/notes/upload", {
      method: "POST",
      body: form,
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(createProcessingNote).toHaveBeenCalledWith(supabase, "user-1", expect.any(String), null);
  });

  it("starts transcription alongside the storage write instead of waiting for it to finish", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createProcessingNote.mockResolvedValue({ id: "note-1" });
    setNoteAudioPath.mockResolvedValue(undefined);
    listSubjectLabels.mockResolvedValue([]);
    transcribeAudioFile.mockResolvedValue("Hello, this is the transcript.");
    finalizeNote.mockResolvedValue({ title: "Lecture", summary: "s", tags: [], todos: [] });
    saveFinalizedNote.mockResolvedValue({ noteId: "note-1", warnings: [] });

    // A storage upload that only resolves once we manually release it, so
    // we can prove transcribeAudioFile was already invoked while the
    // storage write was still pending — the whole point of running them in
    // parallel rather than in sequence.
    let releaseStorageUpload!: () => void;
    const storageUpload = vi.fn(
      () =>
        new Promise((resolve) => {
          releaseStorageUpload = () => resolve({ error: null });
        }),
    );
    const supabase = {
      storage: { from: vi.fn(() => ({ upload: storageUpload })) },
      from: vi.fn(() => ({ update: () => ({ eq: () => Promise.resolve({ error: null }) }) })),
    };
    createServerSupabaseClient.mockResolvedValue(supabase);

    const responsePromise = POST(uploadRequest(mp3File()));

    // Give the handler enough microtask turns to reach (and start) the
    // storage upload without resolving it yet.
    await vi.waitFor(() => {
      expect(storageUpload).toHaveBeenCalled();
    });

    expect(transcribeAudioFile).toHaveBeenCalled();

    releaseStorageUpload();
    await responsePromise;
  });

  it("deletes the note and returns 502 when the storage write fails", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const supabase = makeSupabase({ uploadError: { message: "bucket unreachable" } });
    createServerSupabaseClient.mockResolvedValue(supabase);
    createProcessingNote.mockResolvedValue({ id: "note-1" });
    deleteNote.mockResolvedValue(undefined);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const response = await POST(uploadRequest(mp3File()));

      expect(response.status).toBe(502);
      expect(deleteNote).toHaveBeenCalledWith(supabase, "note-1");
      const body = await response.json();
      expect(JSON.stringify(body)).not.toContain("bucket unreachable");
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("marks the note failed when transcription throws", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const supabase = makeSupabase();
    createServerSupabaseClient.mockResolvedValue(supabase);
    createProcessingNote.mockResolvedValue({ id: "note-1" });
    setNoteAudioPath.mockResolvedValue(undefined);
    transcribeAudioFile.mockRejectedValue(new Error("Transcription failed with status 500"));
    markNoteProcessingFailed.mockResolvedValue(undefined);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const response = await POST(uploadRequest(mp3File()));

      expect(response.status).toBe(200);
      expect(markNoteProcessingFailed).toHaveBeenCalledWith(
        supabase,
        "note-1",
        expect.stringMatching(/transcribe/i),
      );
    } finally {
      errorSpy.mockRestore();
    }
  });
});
