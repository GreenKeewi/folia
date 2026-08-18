import {
  generateSummaryStub,
  generateTagsStub,
  generateTitleStub,
  type Generator,
} from "./generators";
import type { FinalizeOverrides } from "./pipeline";

/**
 * LLM-backed generators for the finalization pass — title, summary and tags
 * only. Study guides and flashcards stay extractive: they are blocked until
 * the transcription foundation is good enough to feed them.
 *
 * Groq exposes an OpenAI-compatible chat endpoint, so this is a plain
 * `fetch` — no SDK dependency. Every generator degrades to its extractive
 * stub when the key is missing, the call fails, or the response is unusable:
 * finalization is never worse than it was with no key configured.
 */

const CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";
/** Verified live against the Groq catalog on 2026-08-18; override with FOLIA_LLM_MODEL. */
const DEFAULT_MODEL = "openai/gpt-oss-120b";
const TIMEOUT_MS = 20_000;
/** One retry on rate limits and server errors; enough for a blip, not a queue. */
const RETRY_DELAYS_MS = [1_500] as const;
const MAX_TOKENS = 400;

/**
 * ~7.5k tokens of transcript. Past this, ship head + tail rather than the
 * whole recording — the route accepts transcripts up to 400k chars, and a
 * note that long must not become a context-window science experiment.
 */
const MAX_TRANSCRIPT_CHARS = 30_000;
const HEAD_CHARS = 27_000;
const TAIL_CHARS = 3_000;

export interface LlmDeps {
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

class LlmError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "LlmError";
    this.status = status;
  }
}

export function createLlmGenerators(deps: LlmDeps = {}): FinalizeOverrides {
  const model = () => deps.model ?? process.env.FOLIA_LLM_MODEL ?? DEFAULT_MODEL;
  const key = () => deps.apiKey ?? process.env.GROQ_API_KEY;
  const doFetch = deps.fetchImpl ?? globalThis.fetch;

  const complete = async (userPrompt: string, json: boolean): Promise<string> => {
    const apiKey = key();
    if (!apiKey) throw new LlmError("GROQ_API_KEY is not configured", 0);

    const payload = {
      model: model(),
      temperature: 0.3,
      max_tokens: MAX_TOKENS,
      // gpt-oss models on Groq take a reasoning-effort knob; these small
      // structured tasks want it low, and other models just ignore extra
      // fields — verified harmless for llama-class requests too.
      reasoning_effort: "low",
      ...(json && { response_format: { type: "json_object" as const } }),
      messages: [{ role: "user" as const, content: userPrompt }],
    };

    let lastError: unknown = new LlmError("LLM call failed", 0);
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
      if (attempt > 0) await delay(RETRY_DELAYS_MS[attempt - 1]);
      try {
        const response = await doFetch(CHAT_URL, {
          method: "POST",
          headers: {
            authorization: `Bearer ${apiKey}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });

        if (!response.ok) {
          throw new LlmError(
            `LLM request failed with status ${response.status}`,
            response.status,
          );
        }

        const data = (await response.json()) as {
          choices?: { message?: { content?: unknown } }[];
        };
        const content = data.choices?.[0]?.message?.content;
        if (typeof content !== "string" || !content.trim()) {
          throw new LlmError("LLM returned no usable content", 0);
        }
        return content.trim();
      } catch (error) {
        lastError = error;
        if (!isRetryable(error)) throw error;
      }
    }
    throw lastError;
  };

  const generateTitle: Generator<string> = async (input) => {
    try {
      const raw = await complete(titlePrompt(transcriptForPrompt(input.transcript)), false);
      return polishTitle(raw) ?? (await generateTitleStub(input));
    } catch {
      return generateTitleStub(input);
    }
  };

  const generateSummary: Generator<string> = async (input) => {
    try {
      const raw = await complete(
        summaryPrompt(transcriptForPrompt(input.transcript)),
        false,
      );
      const summary = raw.replace(/\s+/g, " ").trim();
      return summary || (await generateSummaryStub(input));
    } catch {
      return generateSummaryStub(input);
    }
  };

  const generateTags: Generator<string[]> = async (input) => {
    try {
      const raw = await complete(tagsPrompt(transcriptForPrompt(input.transcript)), true);
      const parsed = JSON.parse(raw) as { tags?: unknown };
      if (!Array.isArray(parsed.tags)) throw new LlmError("Tags response malformed", 0);
      const tags = parsed.tags
        .filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0)
        .map((tag) => tag.trim())
        .slice(0, 5);
      return tags.length > 0 ? tags : generateTagsStub(input);
    } catch {
      return generateTagsStub(input);
    }
  };

  return { generateTitle, generateSummary, generateTags };
}

/** Singleton wired to the process environment — what the API route passes. */
export const llmGenerators: FinalizeOverrides = createLlmGenerators();

function titlePrompt(transcript: string): string {
  return [
    "You write titles for voice notes. Read the transcript and return ONE title naming the subject of the note.",
    "Rules: at most 8 words; no surrounding quotes; no trailing period; do not start with filler like \"Note about\".",
    "Return only the title text.",
    "",
    "Transcript:",
    '"""',
    transcript,
    '"""',
  ].join("\n");
}

function summaryPrompt(transcript: string): string {
  return [
    "You write summaries for voice notes. Read the transcript and write a 2-4 sentence summary stating the main subject and the key points or conclusions actually made.",
    "Do not invent anything that is not in the transcript. Plain prose, no headings, no bullet points, no markdown.",
    "Return only the summary text.",
    "",
    "Transcript:",
    '"""',
    transcript,
    '"""',
  ].join("\n");
}

function tagsPrompt(transcript: string): string {
  return [
    "You tag voice notes. Read the transcript and return a JSON object with exactly this shape: {\"tags\": [\"...\"]}",
    "Rules: 3 to 5 tags; each tag is one or two lowercase words naming a topic that appears in the transcript; no duplicates; no hashtags; no generic words like \"note\", \"voice\", \"recording\".",
    "Return only the JSON object.",
    "",
    "Transcript:",
    '"""',
    transcript,
    '"""',
  ].join("\n");
}

/** Models love decorating their output. Strip the decorations, keep the title. */
function polishTitle(raw: string): string | null {
  const firstLine = raw.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  const stripped = firstLine
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replace(/^\*\*|\*\*$/g, "")
    .replace(/^#+\s*/, "")
    .replace(/[.\s]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return stripped.length > 0 ? stripped : null;
}

function transcriptForPrompt(transcript: string): string {
  if (transcript.length <= MAX_TRANSCRIPT_CHARS) return transcript;
  return `${transcript.slice(0, HEAD_CHARS)}\n\n[… transcript truncated for length …]\n\n${transcript.slice(-TAIL_CHARS)}`;
}

function isRetryable(error: unknown): boolean {
  return (
    (error instanceof LlmError && (error.status === 429 || error.status >= 500)) ||
    (error instanceof Error && error.name === "TimeoutError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
