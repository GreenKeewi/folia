import {
  SttError,
  toSttError,
  type SttDegradationEvent,
  type SttHandlers,
  type SttProvider,
  type SttProviderName,
  type SttSession,
} from "./types";

export interface FallbackHandlers extends SttHandlers {
  /** Fired when the chain moves off a provider, so the UI can surface degraded quality. */
  onProviderChange?: (provider: SttProviderName) => void;
  /**
   * Fired for every failover the chain has to react to: `recovered: true`
   * when the next provider picked up the session (audio is replayed, so
   * nothing is actually lost), `recovered: false` when the whole chain was
   * exhausted and this window of the recording has no transcript.
   */
  onDegraded?: (event: SttDegradationEvent) => void;
}

/**
 * Opens a session on the first provider that accepts it, walking the chain on
 * recoverable failures. A recoverable failure mid-session transparently reopens
 * on the next provider; already-delivered transcript text is kept by the caller.
 */
export async function startSttSession(
  providers: readonly SttProvider[],
  handlers: FallbackHandlers = {},
): Promise<SttSession> {
  if (providers.length === 0) {
    throw new Error("startSttSession requires at least one provider");
  }
  return new FallbackSttSession(providers, handlers).open();
}

class FallbackSttSession implements SttSession {
  #index = -1;
  #active: SttSession | null = null;
  #stopped = false;

  constructor(
    private readonly providers: readonly SttProvider[],
    private readonly handlers: FallbackHandlers,
  ) {}

  get provider(): SttProviderName {
    return this.providers[Math.max(this.#index, 0)].name;
  }

  async open(): Promise<this> {
    await this.#advance(null);
    return this;
  }

  async sendAudio(chunk: Blob): Promise<void> {
    if (this.#stopped) return;
    const session = this.#active;
    if (!session) return;

    try {
      await session.sendAudio(chunk);
    } catch (error) {
      const sttError = toSttError(session.provider, error);
      if (!sttError.isRecoverable) throw sttError;
      await this.#advance(sttError);
      // Replay the chunk that tripped the failover so no audio is dropped.
      await this.#active?.sendAudio(chunk);
    }
  }

  async stop(): Promise<void> {
    this.#stopped = true;
    const session = this.#active;
    this.#active = null;
    await session?.stop();
  }

  /** Moves to the next provider that will accept a session, or throws if none will. */
  async #advance(reason: SttError | null): Promise<void> {
    if (reason) this.handlers.onError?.(reason);

    let lastError: SttError =
      reason ??
      new SttError("speechmatics", "unavailable", "No STT provider available");

    for (let i = this.#index + 1; i < this.providers.length; i += 1) {
      const provider = this.providers[i];
      try {
        const session = await provider.start({
          onPartial: (text) => this.handlers.onPartial?.(text),
          onFinal: (text) => this.handlers.onFinal?.(text),
          onError: (error) => this.#handleSessionError(error),
        });
        this.#index = i;
        this.#active = session;
        this.handlers.onProviderChange?.(provider.name);
        if (reason) {
          this.handlers.onDegraded?.({
            provider: reason.provider,
            kind: reason.kind,
            at: Date.now(),
            recovered: true,
          });
        }
        return;
      } catch (error) {
        lastError = toSttError(provider.name, error);
        if (!lastError.isRecoverable) throw lastError;
        this.handlers.onError?.(lastError);
      }
    }

    this.#index = this.providers.length - 1;
    this.#active = null;
    this.handlers.onDegraded?.({
      provider: lastError.provider,
      kind: lastError.kind,
      at: Date.now(),
      recovered: false,
    });
    throw lastError;
  }

  /** Async errors reported by a live session — failover happens on the next chunk. */
  #handleSessionError(error: SttError): void {
    if (!error.isRecoverable) {
      this.handlers.onError?.(error);
      this.handlers.onDegraded?.({
        provider: error.provider,
        kind: error.kind,
        at: Date.now(),
        recovered: false,
      });
      return;
    }

    this.#active = null;
    // Passing the error through (rather than null) lets #advance both
    // surface it via onError and report the degradation event once it
    // knows whether the failover actually recovered.
    void this.#advance(error).catch(() => {
      // The chain is exhausted; the error was already surfaced via onError
      // and onDegraded from inside #advance.
    });
  }
}
