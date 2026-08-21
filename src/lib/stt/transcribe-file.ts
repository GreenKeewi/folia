import { SttError } from "./types";

const GROQ_TRANSCRIPTIONS_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const DEFAULT_MODEL = "whisper-large-v3-turbo";

export interface TranscribeFileDeps {
  fetchImpl?: typeof fetch;
}

/**
 * Server-side, whole-file counterpart to `POST /api/stt/transcribe` (which
 * exists to proxy the live recorder's per-chunk blobs). There is no
 * streaming/partial path for an already-recorded file, so this makes one
 * call per configured tier and returns the first success — mirroring the
 * free-then-paid order `src/lib/stt/fallback.ts` uses for the realtime
 * session, just without the WebSocket/session machinery a single file
 * doesn't need.
 */
export async function transcribeAudioFile(
  file: Blob,
  filename: string,
  deps: TranscribeFileDeps = {},
): Promise<string> {
  const doFetch = deps.fetchImpl ?? globalThis.fetch;

  const tiers: { tier: "free" | "paid"; apiKey: string | undefined }[] = [
    { tier: "free", apiKey: process.env.GROQ_API_KEY },
    { tier: "paid", apiKey: process.env.GROQ_PAID_API_KEY ?? process.env.GROQ_API_KEY },
  ];

  let lastError: Error | null = null;

  for (const { tier, apiKey } of tiers) {
    if (!apiKey) continue;

    try {
      const form = new FormData();
      form.append("file", file, filename);
      form.append("model", DEFAULT_MODEL);
      form.append("response_format", "json");

      const response = await doFetch(GROQ_TRANSCRIPTIONS_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
      });

      if (!response.ok) {
        const kind =
          response.status === 429
            ? "rate-limited"
            : response.status === 402 || response.status === 403
              ? "quota-exhausted"
              : response.status >= 500
                ? "unavailable"
                : "fatal";
        throw new SttError(
          tier === "free" ? "groq-free" : "groq-paid",
          kind,
          `Transcription failed with status ${response.status}`,
        );
      }

      const { text } = (await response.json()) as { text?: string };
      return (text ?? "").trim();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      // Fatal (e.g. unsupported file/bad request) errors won't be fixed by
      // trying the paid tier with the same file, but recoverable ones might.
      if (error instanceof SttError && !error.isRecoverable) break;
    }
  }

  if (lastError) throw lastError;
  throw new Error("Transcription is not configured for this deployment.");
}
