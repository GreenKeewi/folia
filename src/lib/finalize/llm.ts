import {
  generateSubjectStub,
  generateSummaryStub,
  generateTagsStub,
  generateTitleStub,
  type Generator,
} from "./generators";
import type { FinalizeOverrides } from "./pipeline";
import type { FinalizeInput } from "./types";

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
  "Always respond in the same language as the transcript itself — never " +
  "translate it or switch languages. Do not repeat the same word or phrase " +
  "back to back. Respond with the requested format only — no preamble, no explanation.";

const TITLE_INSTRUCTION =
  "Write a short title naming the main topic of this transcript. " +
  `At most ${TITLE_MAX_WORDS} words. Plain text: no quotes, no trailing period.`;

const SUMMARY_INSTRUCTION =
  "Write a 2-4 sentence summary of this transcript. " +
  "Plain prose, no bullet points.";

const TAGS_INSTRUCTION =
  `List 3-${MAX_TAGS} short topical tags for this transcript. ` +
  "Separate tags with commas. One line: no numbering, no hash symbols.";

const SUBJECT_INSTRUCTION_TEMPLATE = (existing: string[]) =>
  existing.length > 0
    ? `Classify this transcript's single main subject. Prefer reusing one of these existing subjects if it genuinely fits: ${existing.join(", ")}. ` +
      "If none of them fit, propose one new short subject name instead (1-3 words, Title Case). " +
      "Respond with exactly one subject name and nothing else — no explanation, no punctuation."
    : "Classify this transcript's single main subject as one short name (1-3 words, Title Case). " +
      "Respond with exactly one subject name and nothing else — no explanation, no punctuation.";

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
    generateSubject: withFallback(generateSubjectWithLlm, generateSubjectStub),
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

  async function generateSubjectWithLlm(input: FinalizeInput): Promise<string> {
    const instruction = SUBJECT_INSTRUCTION_TEMPLATE(input.existingSubjects ?? []);
    const raw = await complete(instruction, input);
    const firstLine = raw.split("\n")[0] ?? raw;
    const subject = firstLine
      .replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, "")
      .replace(/^\d+[.)]\s*/, "")
      .replace(/\s+/g, " ")
      .replace(/[.!?]+$/, "")
      .trim();
    if (!subject) throw new Error("Generation model returned an empty subject.");
    if (subject.split(/\s+/).length > 5) {
      throw new Error("Generation model returned an unusably long subject.");
    }
    return subject;
  }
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
