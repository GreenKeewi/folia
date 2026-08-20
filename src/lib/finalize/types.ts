import type { StructuredBlock } from "@/components/record/types";

/** A to-do as the live recording produced it, before dedup. */
export interface RawTodo {
  id?: string;
  text: string;
  trigger?: string;
  done?: boolean;
}

export interface FinalizedTodo {
  text: string;
  trigger?: string;
  done: boolean;
  /** Ids (or texts, when ids are absent) of the raw to-dos folded into this one. */
  mergedFrom: string[];
}

export interface FinalizeInput {
  transcript: string;
  blocks?: StructuredBlock[];
  todos?: RawTodo[];
  /** The user's existing subject vocabulary, so classification reuses a label instead of always minting a new one. */
  existingSubjects?: string[];
}

export interface EducationalVerdict {
  isEducational: boolean;
  score: number;
  /** Cue categories that fired, for debugging and for explaining the gate in the UI. */
  signals: string[];
  counterSignals: string[];
}

export interface Flashcard {
  front: string;
  back: string;
}

export interface StudyGuide {
  /** Ordered sections; each is a heading plus a few bullet points. */
  sections: { heading: string; points: string[] }[];
}

export type FinalizationArtifact =
  | "title"
  | "summary"
  | "tags"
  | "subject"
  | "studyGuide"
  | "flashcards";

export interface FinalizationError {
  artifact: FinalizationArtifact;
  message: string;
}

export interface FinalizedNote {
  title: string | null;
  summary: string | null;
  tags: string[] | null;
  subject: string | null;
  todos: FinalizedTodo[];
  educational: EducationalVerdict;
  /** Null when the content is not educational, or when generation failed. */
  studyGuide: StudyGuide | null;
  flashcards: Flashcard[] | null;
  /** Non-empty when some artifacts failed; the rest of the note is still valid. */
  errors: FinalizationError[];
}
