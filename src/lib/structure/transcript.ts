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

export function cleanTranscript(raw: string): string {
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

  if (!/[.!?]$/.test(text)) text += ".";

  return capitalizeSentences(text);
}

function capitalizeSentences(text: string): string {
  return text.replace(
    /(^|[.!?]\s+|\n)([a-z])/g,
    (_, lead: string, letter: string) => lead + letter.toUpperCase(),
  );
}

/** Joins settled segments into the running clean transcript shown on screen. */
export function appendSegment(transcript: string, segment: string): string {
  const cleaned = cleanTranscript(segment);
  if (!cleaned) return transcript;
  return transcript ? `${transcript} ${cleaned}` : cleaned;
}
