import Anthropic from "@anthropic-ai/sdk";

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

/* -------------------------------------------------------------------------
 * Detail-level summary modes (Detail / Short / Explainer / Study Guide)
 *
 * Same server-side-only, direct-Anthropic-SDK pattern as
 * src/lib/structure/format.ts: an injectable `deps.client` and
 * `deps.timeoutMs` for tests, a timeout race, and a deterministic fallback
 * on any failure (no key, timeout, malformed response, thrown error) rather
 * than throwing.
 * ---------------------------------------------------------------------- */

export type SummaryMode = "detail" | "short" | "explainer" | "study_guide";

export const SUMMARY_MODES: SummaryMode[] = [
  "detail",
  "short",
  "explainer",
  "study_guide",
];

export interface StudyGuideTerm {
  term: string;
  definition: string;
}

export interface StudyGuideQA {
  question: string;
  answer: string;
}

/** Prose modes carry `text`; study_guide carries `terms` + `questions` instead. */
export interface SummaryModeContent {
  text?: string;
  terms?: StudyGuideTerm[];
  questions?: StudyGuideQA[];
}

export interface SummaryEnv {
  apiKey?: string;
  model?: string;
}

export interface SummaryDeps {
  /** Override for tests; production constructs a real Anthropic client. */
  client?: Pick<Anthropic.Messages, "create">;
  /** Override for tests; production uses REQUEST_TIMEOUT_MS. */
  timeoutMs?: number;
}

const DEFAULT_MODEL = "claude-haiku-4-5-20251001";
const REQUEST_TIMEOUT_MS = 15_000;
const LIVE_TIMEOUT_MS = 8_000;

/** Generous head of the transcript for the summarization prompt. */
export const MAX_SUMMARY_TRANSCRIPT_CHARS = 24_000;

export function summaryEnvFromProcess(): SummaryEnv {
  return {
    apiKey: process.env.ANTHROPIC_API_KEY,
    model: process.env.ANTHROPIC_SUMMARY_MODEL,
  };
}

const SYSTEM_PROMPTS: Record<SummaryMode, string> = {
  detail:
    "You write a thorough, comprehensive breakdown of a voice-note transcript. " +
    "Cover everything discussed, organized clearly. Use only what is stated in " +
    "the transcript — never invent facts. Write plain prose paragraphs.",
  short:
    "You write a few bullet-point highlights of a voice-note transcript — the " +
    "essential points only, nothing more. Use only what is stated in the " +
    "transcript. Keep each bullet to one short sentence.",
  explainer:
    "You explain the topic of a voice-note transcript as if teaching someone " +
    "encountering it for the first time: introduce it, build up the ideas in " +
    "order, and use plain language. Use only what is stated in the transcript.",
  study_guide:
    "You build a study guide from a voice-note transcript: a short list of key " +
    "terms with one-sentence definitions, and a short list of review " +
    "questions with answers. Use only what is stated in the transcript.",
};

const TOOL_NAME_PROSE = "write_summary";
const TOOL_NAME_STUDY_GUIDE = "write_study_guide";

const PROSE_TOOL: Anthropic.Tool = {
  name: TOOL_NAME_PROSE,
  description: "Record the generated summary text.",
  input_schema: {
    type: "object",
    properties: {
      text: { type: "string", description: "The generated summary." },
    },
    required: ["text"],
  },
};

const STUDY_GUIDE_TOOL: Anthropic.Tool = {
  name: TOOL_NAME_STUDY_GUIDE,
  description: "Record the generated study guide's terms and review questions.",
  input_schema: {
    type: "object",
    properties: {
      terms: {
        type: "array",
        items: {
          type: "object",
          properties: {
            term: { type: "string" },
            definition: { type: "string" },
          },
          required: ["term", "definition"],
        },
      },
      questions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            question: { type: "string" },
            answer: { type: "string" },
          },
          required: ["question", "answer"],
        },
      },
    },
    required: ["terms", "questions"],
  },
};

function fallbackSummaryContent(mode: SummaryMode, transcript: string): SummaryModeContent {
  if (mode === "study_guide") {
    return { terms: [], questions: [] };
  }
  const sentences = transcript
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) return { text: "" };
  if (mode === "short") {
    return { text: sentences.slice(0, 3).map((s) => `- ${s}`).join("\n") };
  }
  return {
    text:
      sentences.length <= 2
        ? sentences.join(" ")
        : `${sentences[0]} ${sentences[Math.floor(sentences.length / 2)]} ${sentences.at(-1)}`,
  };
}

/**
 * Generates a full, cacheable summary in one of the four detail-level modes.
 * On any failure this falls back to a deterministic extractive summary
 * rather than throwing, so an Anthropic outage never blocks the Summary tab.
 */
export async function generateSummary(
  mode: SummaryMode,
  transcript: string,
  deps: SummaryDeps = {},
  env: SummaryEnv = summaryEnvFromProcess(),
): Promise<SummaryModeContent> {
  if (!env.apiKey && !deps.client) {
    return fallbackSummaryContent(mode, transcript);
  }

  try {
    const client = deps.client ?? new Anthropic({ apiKey: env.apiKey }).messages;
    const timeoutMs = deps.timeoutMs ?? REQUEST_TIMEOUT_MS;
    const clipped = transcript.slice(0, MAX_SUMMARY_TRANSCRIPT_CHARS);
    const isStudyGuide = mode === "study_guide";
    const tool = isStudyGuide ? STUDY_GUIDE_TOOL : PROSE_TOOL;
    const toolName = isStudyGuide ? TOOL_NAME_STUDY_GUIDE : TOOL_NAME_PROSE;

    const request = client.create({
      model: env.model || DEFAULT_MODEL,
      max_tokens: 2048,
      system: SYSTEM_PROMPTS[mode],
      tools: [tool],
      tool_choice: { type: "tool", name: toolName },
      messages: [{ role: "user", content: `Transcript:\n${clipped}` }],
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Summary model timed out.")), timeoutMs);
    });

    let response: Anthropic.Message;
    try {
      response = await Promise.race([request, timeout]);
    } finally {
      clearTimeout(timer);
    }

    const toolUse = response.content.find(
      (block): block is Anthropic.ToolUseBlock =>
        block.type === "tool_use" && block.name === toolName,
    );
    if (!toolUse) throw new Error("Summary model did not call the expected tool.");

    const parsed = toolUse.input as Record<string, unknown>;
    if (isStudyGuide) {
      const terms = Array.isArray(parsed.terms)
        ? parsed.terms.flatMap((entry): StudyGuideTerm[] => {
            if (typeof entry !== "object" || entry === null) return [];
            const { term, definition } = entry as Record<string, unknown>;
            if (typeof term !== "string" || !term.trim()) return [];
            if (typeof definition !== "string" || !definition.trim()) return [];
            return [{ term, definition }];
          })
        : [];
      const questions = Array.isArray(parsed.questions)
        ? parsed.questions.flatMap((entry): StudyGuideQA[] => {
            if (typeof entry !== "object" || entry === null) return [];
            const { question, answer } = entry as Record<string, unknown>;
            if (typeof question !== "string" || !question.trim()) return [];
            if (typeof answer !== "string" || !answer.trim()) return [];
            return [{ question, answer }];
          })
        : [];
      if (terms.length === 0 && questions.length === 0) {
        throw new Error("Summary model returned an empty study guide.");
      }
      return { terms, questions };
    }

    if (typeof parsed.text !== "string" || !parsed.text.trim()) {
      throw new Error("Summary model returned malformed text.");
    }
    return { text: parsed.text.trim() };
  } catch {
    return fallbackSummaryContent(mode, transcript);
  }
}

const LIVE_SYSTEM_PROMPT =
  "You write a very short running summary (2-3 sentences) of a voice note " +
  "transcript-so-far, so the speaker can see the gist while they keep talking. " +
  "Use only what is stated. Plain prose, no preamble.";

/**
 * Cheap, cost-sensitive live summary used while recording is in progress:
 * small max_tokens, short system prompt, Haiku 4.5. Matches the `Summarize`
 * signature so it can be passed straight into `createSummaryScheduler`.
 * Falls back to the extractive `summarizeStub` on any failure.
 */
export function createLiveSummarize(
  deps: SummaryDeps = {},
  env: SummaryEnv = summaryEnvFromProcess(),
): Summarize {
  return async (transcript: string) => {
    if (!env.apiKey && !deps.client) {
      return summarizeStub(transcript);
    }

    try {
      const client = deps.client ?? new Anthropic({ apiKey: env.apiKey }).messages;
      const timeoutMs = deps.timeoutMs ?? LIVE_TIMEOUT_MS;
      const clipped = transcript.slice(-MAX_SUMMARY_TRANSCRIPT_CHARS);

      const request = client.create({
        model: env.model || DEFAULT_MODEL,
        max_tokens: 160,
        system: LIVE_SYSTEM_PROMPT,
        messages: [{ role: "user", content: `Transcript so far:\n${clipped}` }],
      });

      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Live summary timed out.")), timeoutMs);
      });

      let response: Anthropic.Message;
      try {
        response = await Promise.race([request, timeout]);
      } finally {
        clearTimeout(timer);
      }

      const textBlock = response.content.find(
        (block): block is Anthropic.TextBlock => block.type === "text",
      );
      if (!textBlock || !textBlock.text.trim()) {
        throw new Error("Live summary model returned no text.");
      }
      return textBlock.text.trim();
    } catch {
      return summarizeStub(transcript);
    }
  };
}
