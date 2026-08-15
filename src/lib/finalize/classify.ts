import type { StructuredBlock } from "@/components/record/types";
import type { EducationalVerdict } from "./types";

/**
 * Educational-content gate for the study guide and flashcards.
 *
 * Heuristic, deliberately: it decides whether to spend LLM calls, so it has to
 * run before them and must be cheap and explainable. It counts cue *categories*
 * rather than raw matches, so one chatty paragraph repeating "for example"
 * cannot on its own clear the bar.
 *
 * Positive categories (teaching-shaped language):
 *   definition   — "X is defined as", "refers to", "known as"
 *   explanation  — "because", "which means", "in other words", "for example"
 *   structure    — "first", "second", "finally", "step one", "the next part"
 *   academic     — domain vocabulary: theorem, derivative, hypothesis, algorithm
 * A LaTeX block adds one point: dictated math is a strong teaching signal.
 *
 * Counter categories (content that looks structured but isn't a lesson):
 *   journal      — "today I", "I felt", "I'm exhausted", "my mum"
 *   meeting      — "action item", "standup", "sprint", "circle back", "attendees"
 *
 * Verdict: educational when the transcript has enough material (>= MIN_WORDS),
 * at least MIN_CATEGORIES distinct positive categories fired, the positive score
 * clears MIN_SCORE, and it strictly beats the counter score.
 */

interface CueCategory {
  name: string;
  patterns: readonly RegExp[];
}

const POSITIVE: readonly CueCategory[] = [
  {
    name: "definition",
    patterns: [
      /\bis\s+defined\s+as\b/i,
      /\b(?:is|are)\s+(?:called|known\s+as)\b/i,
      /\brefers?\s+to\b/i,
      /\bdefinition\s+of\b/i,
      /\bmeans\s+that\b/i,
      /\bwe\s+call\s+(?:this|it|that)\b/i,
    ],
  },
  {
    name: "explanation",
    patterns: [
      /\bbecause\b/i,
      /\bwhich\s+means\b/i,
      /\bin\s+other\s+words\b/i,
      /\bfor\s+example\b/i,
      /\bthe\s+reason\s+(?:is|why)\b/i,
      /\bthis\s+is\s+why\b/i,
      /\btherefore\b/i,
      /\bnotice\s+that\b/i,
      /\brecall\s+that\b/i,
    ],
  },
  {
    name: "structure",
    patterns: [
      /\bfirst(?:ly)?\b[,\s]/i,
      /\bsecond(?:ly)?\b[,\s]/i,
      /\bthird(?:ly)?\b[,\s]/i,
      /\bfinally\b/i,
      /\bstep\s+(?:one|two|three|\d)\b/i,
      /\bthe\s+(?:next|last)\s+(?:part|piece|step|concept)\b/i,
      /\bthere\s+are\s+(?:two|three|four|five|\d+)\s+\w+/i,
    ],
  },
  {
    name: "academic",
    patterns: [
      /\btheorem|proof|lemma|corollary\b/i,
      /\bderivative|integral|coefficient|equation|formula\b/i,
      /\bhypothesis|experiment|variable|molecule|enzyme|neuron\b/i,
      /\balgorithm|complexity|recursion|compiler|data\s+structure\b/i,
      /\bprinciple|law\s+of|theory\s+of|property\s+of\b/i,
      /\blecture|chapter|textbook|syllabus|exam\b/i,
    ],
  },
];

const COUNTER: readonly CueCategory[] = [
  {
    name: "journal",
    patterns: [
      /\btoday\s+i\b/i,
      /\bi\s+(?:felt|feel|was\s+feeling)\b/i,
      /\bi'?m\s+(?:exhausted|tired|anxious|happy|sad|stressed)\b/i,
      /\bmy\s+(?:mum|mom|dad|sister|brother|therapist|partner)\b/i,
      /\bthis\s+(?:morning|evening|weekend)\s+i\b/i,
    ],
  },
  {
    name: "meeting",
    patterns: [
      /\baction\s+items?\b/i,
      /\bstand-?up\b/i,
      /\bsprint|backlog|retro(?:spective)?\b/i,
      /\bcircle\s+back|sync\s+(?:up|with)\b/i,
      /\battendees|agenda\s+item\b/i,
      /\bfollow\s+up\s+with\s+\w+/i,
    ],
  },
];

const MIN_WORDS = 30;
const MIN_CATEGORIES = 2;
const MIN_SCORE = 3;

export function classifyEducational(
  transcript: string,
  blocks: StructuredBlock[] = [],
): EducationalVerdict {
  const signals = matchedCategories(transcript, POSITIVE);
  const counterSignals = matchedCategories(transcript, COUNTER);

  const hasMath = blocks.some((block) => block.kind === "latex");
  if (hasMath) signals.push("math-block");

  const score = signals.length + extraDepth(transcript, POSITIVE);
  const counterScore = counterSignals.length + extraDepth(transcript, COUNTER);

  const isEducational =
    countWords(transcript) >= MIN_WORDS &&
    signals.length >= MIN_CATEGORIES &&
    score >= MIN_SCORE &&
    score > counterScore;

  return { isEducational, score, signals, counterSignals };
}

function matchedCategories(
  text: string,
  categories: readonly CueCategory[],
): string[] {
  return categories
    .filter((category) => category.patterns.some((pattern) => pattern.test(text)))
    .map((category) => category.name);
}

/** One bonus point per category that fires on two or more distinct cues. */
function extraDepth(text: string, categories: readonly CueCategory[]): number {
  return categories.filter(
    (category) =>
      category.patterns.filter((pattern) => pattern.test(text)).length >= 2,
  ).length;
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
