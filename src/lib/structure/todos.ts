/**
 * Heuristic to-do extraction from spoken text.
 *
 * Regex-only by design for the MVP: it runs on every final transcript segment
 * with no per-utterance model cost. An LLM pass would catch implicit commitments
 * this misses ("the deck isn't going to write itself") and resolve pronouns and
 * dates into structured due dates — see the TODO in `summary.ts` for where that
 * wiring would land.
 */

export interface DetectedTodo {
  text: string;
  /** The cue that matched, retained so the UI can explain why a to-do appeared. */
  trigger: string;
}

interface Cue {
  name: string;
  pattern: RegExp;
}

/**
 * Each cue captures the task remainder in group 1. Anchored to a clause start so
 * mid-sentence mentions ("he said I need to relax") do not fire.
 */
const CUES: readonly Cue[] = [
  { name: "todo-label", pattern: /^todo:?\s+(.+)$/i },
  { name: "action-item", pattern: /^action item:?\s+(.+)$/i },
  { name: "remind-me", pattern: /^remind me to\s+(.+)$/i },
  { name: "i-need-to", pattern: /^i(?:'ll)?\s+need\s+to\s+(.+)$/i },
  { name: "i-have-to", pattern: /^i\s+have\s+to\s+(.+)$/i },
  { name: "i-should", pattern: /^i\s+should\s+(.+)$/i },
  { name: "i-must", pattern: /^i\s+must\s+(.+)$/i },
  { name: "we-need-to", pattern: /^we\s+need\s+to\s+(.+)$/i },
  { name: "we-should", pattern: /^we\s+should\s+(.+)$/i },
  { name: "make-sure", pattern: /^(?:let's\s+)?make sure(?:\s+to)?\s+(.+)$/i },
  { name: "dont-forget", pattern: /^don'?t forget(?:\s+to)?\s+(.+)$/i },
  { name: "follow-up", pattern: /^follow up(?:\s+(?:on|with))?\s+(.+)$/i },
];

/** Negative cues: hypotheticals and questions that look like commitments but aren't. */
const NEGATIONS = [
  /^do\s+i\s+(?:really\s+)?need\s+to\b/i,
  /^should\s+i\b/i,
  /\bif\s+i\s+need\s+to\b/i,
  /^i\s+need(?:ed)?\s+to\s+.*\b(?:yesterday|last\s+week|already)\b/i,
];

export function detectTodos(text: string): DetectedTodo[] {
  return splitClauses(text).flatMap((clause) => {
    const todo = detectTodoInClause(clause);
    return todo ? [todo] : [];
  });
}

function detectTodoInClause(clause: string): DetectedTodo | null {
  const trimmed = clause.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith("?")) return null;
  if (NEGATIONS.some((pattern) => pattern.test(trimmed))) return null;

  for (const cue of CUES) {
    const match = cue.pattern.exec(trimmed);
    if (!match) continue;

    const task = normalizeTask(match[1]);
    if (task.length < 2) continue;
    return { text: task, trigger: cue.name };
  }

  return null;
}

/** Splits on sentence enders and the conjunctions people chain tasks with. */
function splitClauses(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\s*[;\n]\s*|\s+(?:and then|and also)\s+/i)
    .flatMap((part) => part.split(/,\s*(?=(?:and\s+)?(?:i|we|todo|remind)\b)/i))
    .map((part) => part.replace(/^and\s+/i, "").trim())
    .filter(Boolean);
}

function normalizeTask(task: string): string {
  const cleaned = task.replace(/[.!,\s]+$/, "").trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}
