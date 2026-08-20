import { stemWord } from "./text";
import type { FinalizeInput, Flashcard, StudyGuide } from "./types";

/**
 * Artifact generators for the finalization pass.
 *
 * TODO: wire each of these to a real LLM call. They are extractive placeholders
 * so the pipeline, the educational gate and the API contract can be built and
 * tested with no API keys configured — same approach as `summarizeStub` in
 * `@/lib/structure/summary`. Swap them by passing overrides to `finalizeNote`;
 * the signatures are the contract and do not need to change.
 */

export type Generator<T> = (input: FinalizeInput) => Promise<T>;

const TITLE_MAX_WORDS = 8;
const SUMMARY_SENTENCES = 3;
const MAX_TAGS = 5;
const MAX_FLASHCARDS = 8;

export const generateTitleStub: Generator<string> = async (input) => {
  const [first] = sentences(input.transcript);
  if (!first) return "Untitled note";

  const body = first.replace(/[.!?]+$/, "");
  // People open a recording by narrating that they are about to start
  // ("Okay, so today we're going to look at the derivative"). Stripping that
  // lead-in is what turns the first sentence into something title-shaped.
  const stripped = stripLeadIn(body) || body;

  const words = stripped.split(/\s+/).slice(0, TITLE_MAX_WORDS);
  while (words.length > 1 && DANGLING.has(words[words.length - 1].toLowerCase())) {
    words.pop();
  }

  const title = words.join(" ");
  return title.charAt(0).toUpperCase() + title.slice(1);
};

const LEAD_INS: readonly RegExp[] = [
  /^(?:so|okay|ok|alright|right|well|now|um|uh|hey)\b[,\s]+/i,
  /^(?:today|this time|in this (?:lecture|video|session|note|recording))\b[,\s]+/i,
  /^(?:we|i|let's|let us)\b\s*(?:'re|'m|are|am|will|would like to|wanna|want to)?\s*(?:going to|gonna)?\s*(?:be)?\s*(?:look(?:ing)? at|talk(?:ing)? about|discuss(?:ing)?|cover(?:ing)?|go(?:ing)? over|start(?:ing)? with|explor(?:e|ing)|examin(?:e|ing))\b\s+/i,
];

/** A title ending on a preposition or article reads as a truncated fragment. */
const DANGLING = new Set([
  "at", "about", "with", "the", "a", "an", "of", "to", "and", "or", "for",
  "in", "on", "is", "are", "that", "which", "by", "from",
]);

function stripLeadIn(text: string): string {
  let result = text.trim();

  // Repeat: real openings stack ("Okay, so today we're going to look at …").
  for (let pass = 0; pass < LEAD_INS.length * 2; pass += 1) {
    const before = result;
    for (const pattern of LEAD_INS) result = result.replace(pattern, "").trim();
    if (result === before) break;
  }

  return result;
}

export const generateSummaryStub: Generator<string> = async (input) => {
  const all = sentences(input.transcript);
  if (all.length === 0) return "";
  if (all.length <= SUMMARY_SENTENCES) return all.join(" ");

  // Evenly spaced picks so the summary covers the whole recording, not just the
  // opening — the live summary already over-weights the start.
  const step = (all.length - 1) / (SUMMARY_SENTENCES - 1);
  const picked = Array.from({ length: SUMMARY_SENTENCES }, (_, i) =>
    all[Math.round(i * step)],
  );
  return [...new Set(picked)].join(" ");
};

export const generateTagsStub: Generator<string[]> = async (input) => {
  // Counted by stem so "change"/"changes" is one topic, surfaced as whichever
  // spelling was said most often.
  const stems = new Map<string, { count: number; forms: Map<string, number> }>();

  for (const word of input.transcript.toLowerCase().match(/\p{L}[\p{L}\p{N}'-]{3,}/gu) ?? []) {
    if (STOPWORDS.has(word)) continue;
    const key = stemWord(word);
    const entry = stems.get(key) ?? { count: 0, forms: new Map() };
    entry.count += 1;
    entry.forms.set(word, (entry.forms.get(word) ?? 0) + 1);
    stems.set(key, entry);
  }

  return [...stems.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, MAX_TAGS)
    .map(([, entry]) => mostCommon(entry.forms));
};

/**
 * Picks the single dominant topic word (by stemmed frequency, same
 * extraction `generateTagsStub` uses) and, if it case-insensitively
 * matches — or is a substring of — one of the caller's existing subject
 * labels, reuses that label verbatim. Otherwise proposes the dominant
 * word, capitalized, as a new subject. This mirrors the LLM version's
 * reuse-first contract (src/lib/finalize/llm.ts) at extractive-stub
 * fidelity.
 */
export const generateSubjectStub: Generator<string> = async (input) => {
  const existing = input.existingSubjects ?? [];
  const stems = new Map<string, { count: number; forms: Map<string, number> }>();

  for (const word of input.transcript.toLowerCase().match(/\p{L}[\p{L}\p{N}'-]{3,}/gu) ?? []) {
    if (STOPWORDS.has(word)) continue;
    const key = stemWord(word);
    const entry = stems.get(key) ?? { count: 0, forms: new Map() };
    entry.count += 1;
    entry.forms.set(word, (entry.forms.get(word) ?? 0) + 1);
    stems.set(key, entry);
  }

  const ranked = [...stems.entries()].sort(
    (a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]),
  );
  if (ranked.length === 0) return existing[0] ?? "General";

  const dominant = mostCommon(ranked[0][1].forms);

  const reuse = existing.find(
    (label) =>
      label.toLowerCase() === dominant.toLowerCase() ||
      label.toLowerCase().includes(dominant.toLowerCase()) ||
      dominant.toLowerCase().includes(label.toLowerCase()),
  );
  if (reuse) return reuse;

  return dominant.charAt(0).toUpperCase() + dominant.slice(1);
};

function mostCommon(forms: Map<string, number>): string {
  return [...forms.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )[0][0];
}

export const generateStudyGuideStub: Generator<StudyGuide> = async (input) => {
  const all = sentences(input.transcript);
  if (all.length === 0) return { sections: [] };

  const concepts = all.filter((sentence) => DEFINITION.test(sentence));
  const takeaways = all.filter((sentence) => EXPLANATION.test(sentence));

  const sections: StudyGuide["sections"] = [];
  if (concepts.length > 0) {
    sections.push({ heading: "Key concepts", points: concepts.slice(0, 6) });
  }
  if (takeaways.length > 0) {
    sections.push({ heading: "Why it matters", points: takeaways.slice(0, 6) });
  }
  if (sections.length === 0) {
    sections.push({ heading: "Overview", points: all.slice(0, 6) });
  }

  return { sections };
};

export const generateFlashcardsStub: Generator<Flashcard[]> = async (input) => {
  const cards: Flashcard[] = [];

  for (const sentence of sentences(input.transcript)) {
    const match = SPLIT_DEFINITION.exec(sentence);
    if (!match) continue;

    // The article is kept and lowercased so the question reads naturally:
    // "A derivative is defined as…" becomes "What is a derivative?".
    const term = lowerFirst(match[1].trim());
    const meaning = match[2].trim().replace(/[.!?]+$/, "");
    if (!term || !meaning) continue;

    cards.push({
      front: `What is ${term}?`,
      back: `${meaning.charAt(0).toUpperCase()}${meaning.slice(1)}.`,
    });
    if (cards.length >= MAX_FLASHCARDS) break;
  }

  return cards;
};

const DEFINITION = /\b(?:is defined as|refers? to|is called|known as|means that)\b/i;
const EXPLANATION = /\b(?:because|which means|in other words|therefore|the reason)\b/i;
const SPLIT_DEFINITION =
  /^(.{2,60}?)\s+(?:is defined as|is called|is known as|refers to|means that)\s+(.+)$/i;

/** Acronyms keep their casing: "DNA is defined as…" must not become "dNA". */
function lowerFirst(text: string): string {
  if (/^[A-Z]{2,}/.test(text)) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function sentences(transcript: string): string[] {
  return transcript
    .split(/(?<=[.!?])\s+/)
    // Dictated transcripts arrive with line breaks mid-sentence; flatten them
    // so the extraction patterns see one continuous sentence.
    .map((sentence) => sentence.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

const STOPWORDS = new Set([
  "that",
  "this",
  "with",
  "from",
  "they",
  "them",
  "then",
  "than",
  "have",
  "has",
  "here",
  "there",
  "what",
  "when",
  "which",
  "were",
  "was",
  "will",
  "would",
  "could",
  "should",
  "about",
  "into",
  "your",
  "you're",
  "just",
  "like",
  "some",
  "also",
  "because",
  "going",
  "really",
  "very",
  "been",
  "their",
  "these",
  "those",
]);
