import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import {
  createProcessingNote,
  deleteNote,
  listSubjectLabels,
  markNoteProcessingFailed,
  setNoteAudioPath,
} from "@/lib/notes/queries";
import { saveFinalizedNote, SaveNoteError } from "@/lib/notes/save";
import { finalizeNote } from "@/lib/finalize";
import { resolveFinalizeOverrides } from "@/lib/finalize/llm";
import { transcribeAudioFile } from "@/lib/stt/transcribe-file";
import { RECORDING_AUDIO_BUCKET } from "@/lib/audio/upload";
import { MAX_UPLOAD_BYTES, titleFromFilename, validateAudioFile } from "@/lib/audio/upload-file";

export const dynamic = "force-dynamic";

/**
 * Extra headroom allowed on top of {@link MAX_UPLOAD_BYTES} when rejecting a
 * request via its Content-Length header, since that header counts the whole
 * multipart envelope (boundaries, filename, other form fields), not just the
 * file bytes. 1MB of slack comfortably covers any realistic envelope while
 * still bounding the buffered body to ~501MB.
 */
const CONTENT_LENGTH_SLACK_BYTES = 1024 * 1024;

/**
 * Accepts an uploaded audio file, creates its note immediately, and kicks off
 * transcription + finalization in the background (via `after`) so the
 * response returns as soon as the file is safely in storage. The client
 * navigates to the note as soon as this responds; `GET
 * /api/notes/[noteId]/status` is polled from there to learn when the
 * background job finishes (or fails).
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in to upload audio." }, { status: 401 });
  }

  // Reject clearly-oversized payloads from the Content-Length header before
  // `request.formData()` buffers the whole body into memory. The header
  // counts the entire multipart envelope (boundaries, filename, other
  // fields), so allow slack above the per-file cap; the precise per-file
  // validation below still runs after parsing. Chunked requests report no
  // Content-Length and skip this pre-check.
  const contentLength = Number(request.headers?.get("content-length") ?? Number.NaN);
  if (
    !Number.isNaN(contentLength) &&
    contentLength > MAX_UPLOAD_BYTES + CONTENT_LENGTH_SLACK_BYTES
  ) {
    return Response.json(
      {
        error: `That file is too large to upload (max ${MAX_UPLOAD_BYTES / (1024 * 1024)}MB).`,
      },
      { status: 413 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json(
      { error: "We couldn't read that upload. Please try again." },
      { status: 400 },
    );
  }

  const file = form.get("file");
  // `instanceof Blob`/`File` can fail across realms (e.g. jsdom's File vs.
  // Node/undici's), so duck-type on the shape a Blob/File actually needs.
  const isFileLike =
    typeof file === "object" &&
    file !== null &&
    typeof (file as Blob).arrayBuffer === "function" &&
    typeof (file as Blob).size === "number" &&
    typeof (file as Blob).type === "string";
  if (!isFileLike) {
    return Response.json({ error: "No audio file was attached." }, { status: 400 });
  }

  const filename = "name" in file && typeof file.name === "string" ? file.name : "upload";
  const validation = validateAudioFile({ type: file.type, name: filename, size: file.size });
  if (!validation.ok) {
    const status = validation.error?.includes("too large") ? 413 : 415;
    return Response.json({ error: validation.error }, { status });
  }

  // Client-measured, best-effort (see readAudioDuration in
  // upload-audio-button.tsx) — used only to show an ETA on the processing
  // view, so an absent/invalid value just means no ETA rather than an error.
  const durationField = form.get("durationSeconds");
  const parsedDuration = typeof durationField === "string" ? Number(durationField) : NaN;
  const durationSeconds =
    Number.isFinite(parsedDuration) && parsedDuration > 0 ? Math.round(parsedDuration) : null;

  const supabase = await createServerSupabaseClient();

  let noteId: string;
  try {
    const created = await createProcessingNote(
      supabase,
      user.id,
      titleFromFilename(filename),
      durationSeconds,
    );
    noteId = created.id;
  } catch (error) {
    console.error("Upload note creation failed", error);
    return Response.json(
      { error: "We couldn't start this note. Please try again." },
      { status: 500 },
    );
  }

  const uploadFilename = `upload.${validation.extension}`;
  // Start transcription (and the subjects lookup it needs) alongside the
  // storage write rather than after it finishes — both only need the
  // in-memory `file`, so there's no reason to serialize them. This roughly
  // overlaps Groq's transcription time with the Storage upload time instead
  // of paying for both back-to-back, which is the single biggest lever on
  // how long "Transcribing…" stays on screen for a long file. If the
  // storage write ends up failing below, these settle in the background and
  // are discarded (`void`/`.catch` — nothing awaits them in that path).
  const transcriptPromise = transcribeAudioFile(file, uploadFilename);
  const subjectsPromise = listSubjectLabels(supabase).then((rows) => rows.map((s) => s.label));

  const path = `${user.id}/${crypto.randomUUID()}.${validation.extension}`;
  const { error: storageError } = await supabase.storage
    .from(RECORDING_AUDIO_BUCKET)
    .upload(path, file, { contentType: file.type || "application/octet-stream" });

  if (storageError) {
    console.error("Upload storage write failed", storageError);
    await deleteNote(supabase, noteId).catch(() => {});
    transcriptPromise.catch(() => {});
    subjectsPromise.catch(() => {});
    return Response.json(
      { error: "We couldn't upload that file. Please try again." },
      { status: 502 },
    );
  }

  try {
    await setNoteAudioPath(supabase, noteId, path);
  } catch (error) {
    console.error("Upload audio path save failed", error);
    await deleteNote(supabase, noteId).catch(() => {});
    transcriptPromise.catch(() => {});
    subjectsPromise.catch(() => {});
    return Response.json(
      { error: "We couldn't upload that file. Please try again." },
      { status: 500 },
    );
  }

  after(() =>
    processUpload({
      supabase,
      userId: user.id,
      noteId,
      audioPath: path,
      transcriptPromise,
      subjectsPromise,
    }),
  );

  return Response.json({ noteId });
}

interface ProcessUploadInput {
  supabase: SupabaseClient;
  userId: string;
  noteId: string;
  /** Storage path already written by setNoteAudioPath — must be re-passed to saveFinalizedNote, which writes its own `audioUrl` (defaulting to null) and would otherwise silently null out the path just set. */
  audioPath: string;
  /** Already in flight — started alongside the storage write (or, on retry, the storage download) so it isn't paid for serially. */
  transcriptPromise: Promise<string>;
  subjectsPromise: Promise<string[]>;
}

/**
 * Transcribes and finalizes an uploaded file, reusing the exact same
 * finalize/save pipeline a live recording goes through
 * (`finalizeNote` + `saveFinalizedNote`) so an uploaded note ends up
 * structurally identical to a recorded one. Exported so the retry route can
 * re-run it against the file already sitting in storage.
 */
export async function processUpload({
  supabase,
  userId,
  noteId,
  audioPath,
  transcriptPromise,
  subjectsPromise,
}: ProcessUploadInput): Promise<void> {
  try {
    const transcript = await transcriptPromise;

    if (!transcript.trim()) {
      await markNoteProcessingFailed(
        supabase,
        noteId,
        "We couldn't detect any speech in this file.",
      );
      return;
    }

    const existingSubjects = await subjectsPromise;
    const finalizedNote = await finalizeNote(
      { transcript, blocks: [], todos: [], existingSubjects },
      resolveFinalizeOverrides(),
    );

    await saveFinalizedNote(supabase, {
      userId,
      transcript,
      blocks: [],
      finalizedNote,
      noteId,
      audioUrl: audioPath,
    });

    const { error } = await supabase
      .from("notes")
      .update({ status: "active" })
      .eq("id", noteId);
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error("Upload processing failed", error);
    const message =
      error instanceof SaveNoteError
        ? error.message
        : error instanceof Error && /transcri/i.test(error.message)
          ? "We couldn't transcribe this file. Please try again."
          : "We couldn't finish processing this upload. Please try again.";
    await markNoteProcessingFailed(supabase, noteId, message).catch(() => {});
  }
}
