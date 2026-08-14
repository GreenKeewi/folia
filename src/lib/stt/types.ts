export type SttProviderName =
  | "speechmatics"
  | "groq-free"
  | "groq-paid";

/** Why a provider became unusable. Everything but "fatal" advances the fallback chain. */
export type SttFailureKind =
  | "unavailable"
  | "rate-limited"
  | "quota-exhausted"
  | "fatal";

export class SttError extends Error {
  readonly kind: SttFailureKind;
  readonly provider: SttProviderName;

  constructor(
    provider: SttProviderName,
    kind: SttFailureKind,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "SttError";
    this.provider = provider;
    this.kind = kind;
  }

  get isRecoverable(): boolean {
    return this.kind !== "fatal";
  }
}

export interface SttHandlers {
  /** Interim text for the current utterance; replaces the previous partial. */
  onPartial?: (text: string) => void;
  /** Settled text for a completed utterance; appended to the transcript. */
  onFinal?: (text: string) => void;
  onError?: (error: SttError) => void;
}

export interface SttSession {
  readonly provider: SttProviderName;
  sendAudio(chunk: Blob): Promise<void>;
  stop(): Promise<void>;
}

export interface SttProvider {
  readonly name: SttProviderName;
  /** Rejects with an SttError when the provider cannot serve this session. */
  start(handlers: SttHandlers): Promise<SttSession>;
}

export function toSttError(
  provider: SttProviderName,
  error: unknown,
  fallbackKind: SttFailureKind = "unavailable",
): SttError {
  if (error instanceof SttError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new SttError(provider, fallbackKind, message, { cause: error });
}
