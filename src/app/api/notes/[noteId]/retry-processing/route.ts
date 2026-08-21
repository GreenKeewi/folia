import { after } from "next/server";
import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { listSubjectLabels, resetNoteProcessing } from "@/lib/notes/queries";
import { RECORDING_AUDIO_BUCKET } from "@/lib/audio/upload";
import { transcribeAudioFile } from "@/lib/stt/transcribe-file";
import { processUpload } from "@/app/api/notes/upload/route";

export const dynamic = "force-dynamic";

/**
 * Re-runs transcription + finalization for a note whose upload previously
 * failed, using the file already sitting in storage — the client never
 * needs to re-select or re-upload it.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ noteId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const { noteId } = await params;
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("notes")
    .select("status, audio_url")
    .eq("id", noteId)
    .maybeSingle();

  if (error) {
    console.error("Retry lookup failed", error);
    return Response.json({ error: "We couldn't retry this note." }, { status: 500 });
  }

  const row = data as { status: string; audio_url: string | null } | null;
  if (!row) {
    return Response.json({ error: "Note not found." }, { status: 404 });
  }
  if (row.status !== "failed" || !row.audio_url) {
    return Response.json(
      { error: "This note isn't in a state that can be retried." },
      { status: 409 },
    );
  }

  const { data: fileData, error: downloadError } = await supabase.storage
    .from(RECORDING_AUDIO_BUCKET)
    .download(row.audio_url);

  if (downloadError || !fileData) {
    console.error("Retry audio download failed", downloadError);
    return Response.json(
      { error: "We couldn't find that upload's audio to retry it." },
      { status: 500 },
    );
  }

  await resetNoteProcessing(supabase, noteId);

  const filename = row.audio_url.split("/").pop() ?? "upload";
  // Same overlap as the initial upload: start transcription immediately
  // rather than waiting until after() fires.
  const transcriptPromise = transcribeAudioFile(fileData, filename);
  const subjectsPromise = listSubjectLabels(supabase).then((rows) => rows.map((s) => s.label));

  after(() =>
    processUpload({
      supabase,
      userId: user.id,
      noteId,
      audioPath: row.audio_url as string,
      transcriptPromise,
      subjectsPromise,
    }),
  );

  return Response.json({ ok: true });
}
