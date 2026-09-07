import {
  generateFlashcardsStub,
  generateStudyGuideStub,
  generateSummaryStub,
  generateTagsStub,
  generateTitleStub,
  type Generator,
} from "./generators";
import type { FinalizeOverrides } from "./pipeline";
import type { FinalizeInput, Flashcard, StudyGuide } from "./types";

/**
 * LLM-backed artifact generators for the finalization pass.
 *
 * Server-side only: the API key is read from the environment and never
 * crosses the wire. Wired in by `POST /api/notes/finalize` via the
 * `overrides` parameter of `finalizeNote` — the stubs in `generators.ts`
 * remain the no-key / failure path, so a Groq outage degrades to the
 * extractive placeholders instead of costing the user their artifacts.
 */

const CHAT_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "llama-3.1-8b-instant";

/** Bounds latency and cost; the extractive stub sees the full transcript. */
const REQUEST_TIMEOUT_MS = 12_000;

/**
 * ~6k tokens of head for the prompt + response. Titles and tags need far
 * less; the summary benefits from the whole recording, so all three get the
 * same generous head of the transcript. Exported for the test suite.
 */
export const MAX_TRANSCRIPT_CHARS = 24_000;

const TITLE_MAX_WORDS = 8;
const MAX_TAGS = 5;
const TAG_MAX_WORDS = 3;

export interface LlmEnv {
  apiKey?: string;
  model?: string;
}

export interface LlmDeps {
  fetchImpl?: typeof fetch;
  /** Override for tests; production uses REQUEST_TIMEOUT_MS. */
  timeoutMs?: number;
}

/**
 * Reads the same Groq key pair the STT route uses, so a deployment that can
 * transcribe can also finalize.
 */
function envFromProcess(): LlmEnv {
  return {
    apiKey:
      process.env.GROQ_PAID_API_KEY ?? process.env.GROQ_API_KEY,
    model: process.env.GROQ_TEXT_MODEL,
  };
}

const SYSTEM_PROMPT =
  "You write concise, faithful metadata for voice-note transcripts. " +
  "Use only information present in the transcript. Never invent facts. " +
  "Respond with the requested format only — no preamble, no explanation.";

const TITLE_INSTRUCTION =
  "Write a short title naming the main topic of this transcript. " +
  `At most ${TITLE_MAX_WORDS} words. Plain text: no quotes, no trailing period.`;

const SUMMARY_INSTRUCTION =
  "Write a 2-4 sentence summary of this transcript. " +
  "Plain prose, no bullet points.";

const TAGS_INSTRUCTION =
  `List 3-${MAX_TAGS} short topical tags for this transcript. ` +
  "Separate tags with commas. One line: no numbering, no hash symbols.";

const MAX_STUDY_GUIDE_SECTIONS = 4;
const MAX_STUDY_GUIDE_POINTS = 6;
const MAX_FLASHCARDS = 8;

const STUDY_GUIDE_INSTRUCTION =
  `Write a study guide with 2-${MAX_STUDY_GUIDE_SECTIONS} sections covering this transcript, ` +
  `each with up to ${MAX_STUDY_GUIDE_POINTS} short bullet points. ` +
  "Respond with ONLY a JSON object of this exact shape, no markdown fences, no prose: " +
  '{"sections":[{"heading":"string","points":["string"]}]}';

const FLASHCARDS_INSTRUCTION =
  `Write ${MAX_FLASHCARDS} question/answer flashcards covering the key facts and concepts ` +
  "in this transcript. Respond with ONLY a JSON array of this exact shape, no markdown " +
  'fences, no prose: [{"front":"string","back":"string"}]';

/**
 * Returns the overrides for `finalizeNote`: LLM-backed title, summary and
 * tags when a Groq key is configured, `{}` (pure stubs) otherwise. Each
 * generator falls back to its stub on any failure, so one flaky call never
 * blanks an artifact or surfaces an error to the user.
 */
export function resolveFinalizeOverrides(
  env: LlmEnv = envFromProcess(),
  deps: LlmDeps = {},
): FinalizeOverrides {
  if (!env.apiKey) return {};

  const config = { ...env, ...deps };
  const timeoutMs = config.timeoutMs ?? REQUEST_TIMEOUT_MS;
  return {
    generateTitle: withFallback(generateTitleWithLlm, generateTitleStub),
    generateSummary: withFallback(generateSummaryWithLlm, generateSummaryStub),
    generateTags: withFallback(generateTagsWithLlm, generateTagsStub),
    generateStudyGuide: withFallback(generateStudyGuideWithLlm, generateStudyGuideStub),
    generateFlashcards: withFallback(generateFlashcardsWithLlm, generateFlashcardsStub),
  };

  async function complete(instruction: string, input: FinalizeInput) {
    const transcript = input.transcript.slice(0, MAX_TRANSCRIPT_CHARS);
    const doFetch = config.fetchImpl ?? globalThis.fetch;

    const request = doFetch(CHAT_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: env.model || DEFAULT_MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `${instruction}\n\nTranscript:\n${transcript}` },
        ],
        temperature: 0.3,
      }),
    });

    // Race the fetch against a timer: a provider that hangs (or a fetch
    // implementation that ignores AbortSignal) must not hang finalization.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error("Generation model timed out.")),
        timeoutMs,
      );
    });

    let response: Response;
    try {
      response = await Promise.race([request, timeout]);
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      // Status only — never echo response bodies, which can quote the key.
      throw new Error(`Generation model returned ${response.status}.`);
    }

    const body = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = body.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error("Generation model returned no content.");
    return content;
  }

  async function generateTitleWithLlm(input: FinalizeInput): Promise<string> {
    const raw = await complete(TITLE_INSTRUCTION, input);
    // LLMs love decorating one-liners: quotes, backticks, trailing periods.
    const firstLine = raw.split("\n")[0] ?? raw;
    const cleaned = firstLine
      .replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, "")
      .replace(/\s+/g, " ")
      .replace(/[.!?]+$/, "")
      .trim();
    if (!cleaned) throw new Error("Generation model returned an empty title.");

    const words = cleaned.split(" ");
    const title = words.slice(0, TITLE_MAX_WORDS).join(" ");
    return title.charAt(0).toUpperCase() + title.slice(1);
  }

  async function generateSummaryWithLlm(input: FinalizeInput): Promise<string> {
    const raw = await complete(SUMMARY_INSTRUCTION, input);
    const summary = raw.replace(/\s+/g, " ").trim();
    if (!summary) throw new Error("Generation model returned an empty summary.");
    return summary;
  }

  async function generateTagsWithLlm(input: FinalizeInput): Promise<string[]> {
    const raw = await complete(TAGS_INSTRUCTION, input);
    const tags: string[] = [];

    for (const part of raw.split(/[\n,]+/)) {
      const tag = part
        .trim()
        .replace(/^\d+[.)]\s*/, "") // "1. calculus" → "calculus"
        .replace(/^#+\s*/, "")
        .replace(/[.!?]+$/, "")
        .trim();
      if (!tag) continue;
      if (tag.split(/\s+/).length > TAG_MAX_WORDS) continue;
      if (tags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
        continue;
      }
      tags.push(tag);
      if (tags.length >= MAX_TAGS) break;
    }

    if (tags.length === 0) {
      throw new Error("Generation model returned no usable tags.");
    }
    return tags;
  }

  async function generateStudyGuideWithLlm(input: FinalizeInput): Promise<StudyGuide> {
    const raw = await complete(STUDY_GUIDE_INSTRUCTION, input);
    const parsed = parseJson(raw);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !Array.isArray((parsed as { sections?: unknown }).sections)
    ) {
      throw new Error("Generation model returned an invalid study guide.");
    }

    const sections = (parsed as { sections: unknown[] }).sections
      .map((section) => {
        if (typeof section !== "object" || section === null) return null;
        const heading = String((section as { heading?: unknown }).heading ?? "").trim();
        const rawPoints = (section as { points?: unknown }).points;
        if (!heading || !Array.isArray(rawPoints)) return null;

        const points = rawPoints
          .map((point) => (typeof point === "string" ? point.trim() : ""))
          .filter(Boolean)
          .slice(0, MAX_STUDY_GUIDE_POINTS);
        if (points.length === 0) return null;

        return { heading, points };
      })
      .filter((section): section is { heading: string; points: string[] } => section !== null)
      .slice(0, MAX_STUDY_GUIDE_SECTIONS);

    if (sections.length === 0) {
      throw new Error("Generation model returned an empty study guide.");
    }
    return { sections };
  }

  async function generateFlashcardsWithLlm(input: FinalizeInput): Promise<Flashcard[]> {
    const raw = await complete(FLASHCARDS_INSTRUCTION, input);
    const parsed = parseJson(raw);

    if (!Array.isArray(parsed)) {
      throw new Error("Generation model returned invalid flashcards.");
    }

    const cards: Flashcard[] = parsed
      .map((card) => {
        if (typeof card !== "object" || card === null) return null;
        const front = String((card as { front?: unknown }).front ?? "").trim();
        const back = String((card as { back?: unknown }).back ?? "").trim();
        if (!front || !back) return null;
        return { front, back };
      })
      .filter((card): card is Flashcard => card !== null)
      .slice(0, MAX_FLASHCARDS);

    if (cards.length === 0) {
      throw new Error("Generation model returned no usable flashcards.");
    }
    return cards;
  }
}

/**
 * Models routinely wrap JSON answers in a markdown code fence despite being
 * told not to; strip one off before parsing. Throws (rather than returning
 * `null`) on anything unparseable so callers can rely on `withFallback`.
 */
function parseJson(raw: string): unknown {
  const fenced = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  return JSON.parse(fenced);
}

function withFallback<T>(llm: Generator<T>, stub: Generator<T>): Generator<T> {
  return async (input) => {
    try {
      return await llm(input);
    } catch {
      // The stub is the designed degraded mode — the pipeline records no
      // error and the user still gets a decent artifact.
      return stub(input);
    }
  };
}
