import { stemWord } from "./text";
import type { FinalizedTodo, RawTodo } from "./types";

/**
 * Collapses the incrementally-extracted to-dos into a clean list.
 *
 * Two passes, both pure:
 *   1. Exact match on a normalized key (lowercased, punctuation and filler words
 *      stripped) — catches "Email Priya." vs "email Priya".
 *   2. Near-duplicate match on content-word overlap (Jaccard >= SIMILARITY, or
 *      one to-do's words being a subset of another's) — catches the rephrasings
 *      people produce when they repeat themselves mid-recording, e.g.
 *      "email Priya about the deck" / "email Priya about the deck tomorrow".
 *
 * The longest phrasing wins as the surviving text, since it carries the most
 * detail; the merged group keeps the first-seen position so the list still reads
 * in the order things were said. `done` is sticky: if any member was checked
 * off, the survivor is done.
 */

const SIMILARITY = 0.6;

const FILLER = new Set([
  "a",
  "an",
  "the",
  "to",
  "of",
  "for",
  "and",
  "on",
  "in",
  "at",
  "my",
  "our",
  "please",
  "also",
  "just",
  "really",
  "actually",
]);

export function dedupeTodos(todos: RawTodo[]): FinalizedTodo[] {
  const groups: { words: Set<string>; members: RawTodo[] }[] = [];

  for (const todo of todos) {
    const words = contentWords(todo.text);
    if (words.size === 0) continue;

    const existing = groups.find((group) => isDuplicate(group.words, words));
    if (existing) {
      existing.members.push(todo);
      // Widen the group to the union so a chain of small rephrasings still
      // matches the group it grew from.
      for (const word of words) existing.words.add(word);
      continue;
    }

    groups.push({ words: new Set(words), members: [todo] });
  }

  return groups.map(toFinalized);
}

function toFinalized(group: { members: RawTodo[] }): FinalizedTodo {
  const survivor = group.members.reduce((best, todo) =>
    todo.text.trim().length > best.text.trim().length ? todo : best,
  );

  return {
    text: survivor.text.trim(),
    trigger: survivor.trigger,
    done: group.members.some((todo) => todo.done === true),
    mergedFrom: group.members.map((todo) => todo.id ?? todo.text.trim()),
  };
}

function isDuplicate(a: Set<string>, b: Set<string>): boolean {
  const shared = [...b].filter((word) => a.has(word)).length;
  if (shared === 0) return false;

  // A strict subset is a duplicate: the shorter phrasing says nothing new.
  if (shared === b.size || shared === a.size) return true;

  const union = new Set([...a, ...b]).size;
  return shared / union >= SIMILARITY;
}

function contentWords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(stemWord)
    .filter((word) => !FILLER.has(word));

  return new Set(words);
}
