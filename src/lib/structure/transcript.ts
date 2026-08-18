/**
 * Light formatting pass over raw STT output: providers return lowercase,
 * unpunctuated runs, and spoken punctuation is often literal ("comma").
 * Deliberately conservative — it never rewrites words, only spacing, casing,
 * and punctuation, so the transcript stays faithful to what was said.
 */

const SPOKEN_PUNCTUATION: ReadonlyArray<[RegExp, string]> = [
  [/\s+\bfull stop\b/gi, "."],
  [/\s+\bperiod\b(?=\s|$)/gi, "."],
  [/\s+\bcomma\b/gi, ","],
  [/\s+\bquestion mark\b/gi, "?"],
  [/\s+\bexclamation (?:mark|point)\b/gi, "!"],
  [/\s+\bnew line\b/gi, "\n"],
];

export function cleanTranscript(
  raw: string,
  options: {
    forceTerminalPunctuation?: boolean;
    capitalizeFirst?: boolean;
  } = {},
): string {
  const { forceTerminalPunctuation = true, capitalizeFirst = true } = options;
  if (!raw.trim()) return "";

  let text = raw.replace(/\s+/g, " ").trim();

  for (const [pattern, replacement] of SPOKEN_PUNCTUATION) {
    text = text.replace(pattern, replacement);
  }

  text = text
    .replace(/\s+([,.!?;:])/g, "$1")
    .replace(/([,;:])(?=\S)/g, "$1 ")
    .replace(/([.!?])(?=[A-Za-z])/g, "$1 ")
    .replace(/\bi\b/g, "I")
    .replace(/ *\n */g, "\n");

  if (forceTerminalPunctuation && !/[.!?]$/.test(text)) text += ".";

  return capitalizeSentences(text, capitalizeFirst);
}

function capitalizeSentences(text: string, capitalizeFirst = true): string {
  return text.replace(
    /(^|[.!?]\s+|\n)([a-z])/g,
    (match: string, lead: string, letter: string) => {
      if (lead === "" && !capitalizeFirst) return match;
      return lead + letter.toUpperCase();
    },
  );
}

/**
 * Joins settled segments into the running clean transcript shown on screen.
 *
 * Providers chop audio into fixed-length or best-effort chunks that don't
 * line up with real sentence boundaries (e.g. Groq/Whisper transcribes each
 * recorder chunk as a standalone "final" — see src/lib/stt/groq.ts). If we
 * force terminal punctuation onto every segment, a sentence spoken across a
 * chunk boundary gets a spurious period stuck in the middle of it. So a
 * segment only contributes the punctuation the provider actually produced;
 * a trailing "." is added once, for the whole transcript, in
 * finalizeTranscript when recording stops.
 */
export function appendSegment(transcript: string, segment: string): string {
  const startsNewSentence = !transcript || /[.!?]$/.test(transcript);
  const cleaned = cleanTranscript(segment, {
    forceTerminalPunctuation: false,
    capitalizeFirst: startsNewSentence,
  });
  if (!cleaned) return transcript;
  return transcript ? `${transcript} ${cleaned}` : cleaned;
}

/** Ensures the transcript ends with terminal punctuation once recording stops. */
export function finalizeTranscript(transcript: string): string {
  const trimmed = transcript.trim();
  if (!trimmed) return trimmed;
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}
