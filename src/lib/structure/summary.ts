export type Summarize = (transcript: string) => Promise<string>;

export interface SummarySchedulerOptions {
  summarize?: Summarize;
  /** Quiet period after the last transcript update before regenerating. */
  debounceMs?: number;
  /** Below this, there isn't enough material for a summary worth showing. */
  minWords?: number;
  onSummary?: (summary: string) => void;
  onError?: (error: unknown) => void;
}

export interface SummaryScheduler {
  /** Called on every transcript change; only the trailing call does work. */
  push(transcript: string): void;
  /** Forces a pending regeneration to run now — used when the session stops. */
  flush(): Promise<void>;
  dispose(): void;
}

export const DEFAULT_SUMMARY_DEBOUNCE_MS = 4000;
const DEFAULT_MIN_WORDS = 25;

/**
 * TODO: wire to a real LLM. This extractive placeholder keeps the record screen
 * useful with no API keys configured; swap it for a hosted call by passing
 * `summarize` — the scheduler's triggering contract does not change.
 */
export const summarizeStub: Summarize = async (transcript) => {
  const sentences = transcript
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  if (sentences.length === 0) return "";
  return sentences.length <= 2
    ? sentences.join(" ")
    : `${sentences[0]} ${sentences[Math.floor(sentences.length / 2)]} ${sentences.at(-1)}`;
};

export function createSummaryScheduler(
  options: SummarySchedulerOptions = {},
): SummaryScheduler {
  const {
    summarize = summarizeStub,
    debounceMs = DEFAULT_SUMMARY_DEBOUNCE_MS,
    minWords = DEFAULT_MIN_WORDS,
    onSummary,
    onError,
  } = options;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: string | null = null;
  let lastSummarized: string | null = null;
  let disposed = false;
  let inFlight: Promise<void> = Promise.resolve();

  const clear = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const run = async () => {
    const transcript = pending;
    pending = null;
    clear();

    if (disposed || transcript === null) return;
    if (transcript === lastSummarized) return;
    if (countWords(transcript) < minWords) return;

    lastSummarized = transcript;
    try {
      const summary = await summarize(transcript);
      if (!disposed && summary.trim()) onSummary?.(summary.trim());
    } catch (error) {
      // Let the next push retry this transcript rather than pinning a failure.
      lastSummarized = null;
      onError?.(error);
    }
  };

  return {
    push(transcript) {
      if (disposed) return;
      pending = transcript;
      clear();
      timer = setTimeout(() => {
        inFlight = run();
      }, debounceMs);
    },
    async flush() {
      if (disposed) return;
      clear();
      inFlight = run();
      await inFlight;
    },
    dispose() {
      disposed = true;
      pending = null;
      clear();
    },
  };
}

function countWords(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length;
}
