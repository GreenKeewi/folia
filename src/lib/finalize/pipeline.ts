import { classifyEducational } from "./classify";
import { dedupeTodos } from "./dedupe-todos";
import {
  generateFlashcardsStub,
  generateStudyGuideStub,
  generateSummaryStub,
  generateSubjectStub,
  generateTagsStub,
  generateTitleStub,
  type Generator,
} from "./generators";
import type {
  FinalizationArtifact,
  FinalizationError,
  FinalizedNote,
  FinalizeInput,
  Flashcard,
  StudyGuide,
} from "./types";

export interface FinalizeOverrides {
  generateTitle?: Generator<string>;
  generateSummary?: Generator<string>;
  generateTags?: Generator<string[]>;
  generateSubject?: Generator<string>;
  generateStudyGuide?: Generator<StudyGuide>;
  generateFlashcards?: Generator<Flashcard[]>;
}

/** Below this there isn't enough material to generate anything worth showing. */
const MIN_WORDS = 5;

/**
 * Runs the post-recording finalization pass.
 *
 * Order: the two pure passes first — to-do dedup and the educational
 * classification — because they are deterministic, cost nothing, and the
 * classification gates whether the study guide and flashcards are generated at
 * all. The generative artifacts then run concurrently; each is isolated, so a
 * failure in one is recorded in `errors` and leaves the others intact. The pass
 * as a whole never rejects.
 */
export async function finalizeNote(
  input: FinalizeInput,
  overrides: FinalizeOverrides = {},
): Promise<FinalizedNote> {
  const {
    generateTitle = generateTitleStub,
    generateSummary = generateSummaryStub,
    generateTags = generateTagsStub,
    generateSubject = generateSubjectStub,
    generateStudyGuide = generateStudyGuideStub,
    generateFlashcards = generateFlashcardsStub,
  } = overrides;

  const transcript = input.transcript ?? "";
  const blocks = input.blocks ?? [];
  const normalized: FinalizeInput = { ...input, transcript, blocks };

  const todos = dedupeTodos(input.todos ?? []);
  const educational = classifyEducational(transcript, blocks);
  const errors: FinalizationError[] = [];

  // Too short to say anything about: skip the generative pass entirely rather
  // than inventing a title for three words of audio.
  if (countWords(transcript) < MIN_WORDS) {
    return {
      title: null,
      summary: null,
      tags: null,
      subject: null,
      todos,
      educational,
      studyGuide: null,
      flashcards: null,
      errors,
    };
  }

  const run = async <T>(
    artifact: FinalizationArtifact,
    generator: Generator<T>,
  ): Promise<T | null> => {
    try {
      return await generator(normalized);
    } catch (error) {
      errors.push({ artifact, message: messageFor(error) });
      return null;
    }
  };

  const [title, summary, tags, subject, studyGuide, flashcards] = await Promise.all([
    run("title", generateTitle),
    run("summary", generateSummary),
    run("tags", generateTags),
    run("subject", generateSubject),
    educational.isEducational
      ? run("studyGuide", generateStudyGuide)
      : Promise.resolve(null),
    educational.isEducational
      ? run("flashcards", generateFlashcards)
      : Promise.resolve(null),
  ]);

  return {
    title: emptyToNull(title),
    summary: emptyToNull(summary),
    tags: tags && tags.length > 0 ? tags : null,
    subject: emptyToNull(subject),
    todos,
    educational,
    studyGuide: studyGuide && studyGuide.sections.length > 0 ? studyGuide : null,
    flashcards: flashcards && flashcards.length > 0 ? flashcards : null,
    errors,
  };
}

function emptyToNull(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function messageFor(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Generation failed.";
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
