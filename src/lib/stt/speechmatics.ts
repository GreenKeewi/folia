import {
  SttError,
  type SttHandlers,
  type SttProvider,
  type SttSession,
} from "./types";

const PROVIDER = "speechmatics" as const;

/** Realtime v2 protocol messages we care about. */
interface SpeechmaticsMessage {
  message: string;
  metadata?: { transcript?: string };
  reason?: string;
  type?: string;
}

export interface SpeechmaticsConfig {
  /** Mints a short-lived JWT server-side; the account key never reaches the browser. */
  fetchToken: () => Promise<{ token: string; url: string }>;
  language?: string;
  createSocket?: (url: string) => WebSocket;
}

/**
 * Speechmatics realtime transcription over WebSocket.
 *
 * Audio chunks arrive as `Blob`s from MediaRecorder and are forwarded as binary
 * frames; the server replies with AddPartialTranscript / AddTranscript messages.
 */
export function createSpeechmaticsProvider(
  config: SpeechmaticsConfig,
): SttProvider {
  return {
    name: PROVIDER,
    async start(handlers) {
      const { token, url } = await fetchTokenOrFail(config);
      const socket = (config.createSocket ?? defaultCreateSocket)(
        `${url}?jwt=${encodeURIComponent(token)}`,
      );
      socket.binaryType = "arraybuffer";
      return openSession(socket, config, handlers);
    },
  };
}

async function fetchTokenOrFail(config: SpeechmaticsConfig) {
  try {
    return await config.fetchToken();
  } catch (error) {
    throw new SttError(
      PROVIDER,
      "unavailable",
      "Could not obtain a Speechmatics realtime token",
      { cause: error },
    );
  }
}

function defaultCreateSocket(url: string): WebSocket {
  return new WebSocket(url);
}

function openSession(
  socket: WebSocket,
  config: SpeechmaticsConfig,
  handlers: SttHandlers,
): Promise<SttSession> {
  return new Promise<SttSession>((resolve, reject) => {
    let settled = false;
    let endOfTranscript: (() => void) | null = null;

    const fail = (kind: "unavailable" | "rate-limited", message: string) => {
      const error = new SttError(PROVIDER, kind, message);
      if (settled) handlers.onError?.(error);
      else {
        settled = true;
        reject(error);
      }
    };

    socket.addEventListener("open", () => {
      socket.send(
        JSON.stringify({
          message: "StartRecognition",
          audio_format: { type: "file" },
          transcription_config: {
            language: config.language ?? "en",
            operating_point: "enhanced",
            enable_partials: true,
            max_delay: 1,
          },
        }),
      );
    });

    socket.addEventListener("message", (event: MessageEvent) => {
      let payload: SpeechmaticsMessage;
      try {
        payload = JSON.parse(String(event.data));
      } catch {
        return;
      }

      switch (payload.message) {
        case "RecognitionStarted":
          settled = true;
          resolve(session);
          break;
        case "AddPartialTranscript":
          emit(handlers.onPartial, payload);
          break;
        case "AddTranscript":
          emit(handlers.onFinal, payload);
          break;
        case "EndOfTranscript":
          endOfTranscript?.();
          break;
        case "Error":
          fail(
            isRateLimit(payload) ? "rate-limited" : "unavailable",
            payload.reason ?? "Speechmatics reported an error",
          );
          break;
      }
    });

    socket.addEventListener("error", () => {
      fail("unavailable", "Speechmatics websocket error");
    });

    socket.addEventListener("close", () => {
      endOfTranscript?.();
      if (!settled) fail("unavailable", "Speechmatics closed the connection");
    });

    const session: SttSession = {
      provider: PROVIDER,
      async sendAudio(chunk) {
        if (socket.readyState !== 1) {
          throw new SttError(
            PROVIDER,
            "unavailable",
            "Speechmatics socket is not open",
          );
        }
        socket.send(await chunk.arrayBuffer());
      },
      stop() {
        if (socket.readyState !== 1) {
          socket.close();
          return Promise.resolve();
        }
        // Wait for the server to flush remaining AddTranscript messages.
        return new Promise<void>((done) => {
          endOfTranscript = () => {
            socket.close();
            done();
          };
          socket.send(JSON.stringify({ message: "EndOfStream" }));
        });
      },
    };
  });
}

function emit(
  handler: ((text: string) => void) | undefined,
  payload: SpeechmaticsMessage,
) {
  const transcript = payload.metadata?.transcript;
  if (transcript) handler?.(transcript);
}

function isRateLimit(payload: SpeechmaticsMessage): boolean {
  const type = payload.type ?? "";
  return type === "quota_exceeded" || type === "job_error";
}
