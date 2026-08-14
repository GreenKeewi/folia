import {
  SttError,
  type SttProvider,
  type SttProviderName,
  type SttSession,
} from "./types";

export type GroqTier = "free" | "paid";

export interface GroqConfig {
  tier: GroqTier;
  /**
   * Proxy route that forwards the chunk to Groq's
   * POST /openai/v1/audio/transcriptions with the server-held API key.
   */
  endpoint?: string;
  model?: string;
  language?: string;
  fetchImpl?: typeof fetch;
}

const DEFAULT_ENDPOINT = "/api/stt/transcribe";
const DEFAULT_MODEL = "whisper-large-v3-turbo";

/**
 * Groq Whisper transcription. Unlike Speechmatics this is not streaming — each
 * recorder chunk is transcribed as a standalone file, so every result is final.
 */
export function createGroqProvider(config: GroqConfig): SttProvider {
  const name: SttProviderName =
    config.tier === "free" ? "groq-free" : "groq-paid";
  const endpoint = config.endpoint ?? DEFAULT_ENDPOINT;
  const doFetch = config.fetchImpl ?? globalThis.fetch;

  return {
    name,
    async start(handlers) {
      let stopped = false;

      const session: SttSession = {
        provider: name,
        async sendAudio(chunk) {
          if (stopped) return;

          const body = new FormData();
          body.append("file", chunk, "chunk.webm");
          body.append("model", config.model ?? DEFAULT_MODEL);
          body.append("tier", config.tier);
          if (config.language) body.append("language", config.language);

          const response = await doFetch(endpoint, { method: "POST", body });

          if (!response.ok) {
            throw new SttError(
              name,
              failureKindForStatus(response.status),
              `Groq transcription failed with status ${response.status}`,
            );
          }

          const text = (await response.json())?.text;
          if (typeof text === "string" && text.trim()) {
            handlers.onFinal?.(text.trim());
          }
        },
        async stop() {
          stopped = true;
        },
      };

      return session;
    },
  };
}

function failureKindForStatus(status: number) {
  if (status === 429) return "rate-limited" as const;
  if (status === 402 || status === 403) return "quota-exhausted" as const;
  if (status >= 500) return "unavailable" as const;
  return "fatal" as const;
}
