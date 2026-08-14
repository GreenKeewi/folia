import { describe, expect, it } from "vitest";
import { appendSegment, cleanTranscript } from "./transcript";

describe("cleanTranscript", () => {
  it("capitalises the opening word and terminates the sentence", () => {
    expect(cleanTranscript("hello there")).toBe("Hello there.");
  });

  it("collapses runs of whitespace", () => {
    expect(cleanTranscript("hello    there   friend")).toBe(
      "Hello there friend.",
    );
  });

  it("converts spoken punctuation into real punctuation", () => {
    expect(cleanTranscript("wait comma what full stop")).toBe("Wait, what.");
    expect(cleanTranscript("really question mark")).toBe("Really?");
  });

  it("capitalises the standalone pronoun I", () => {
    expect(cleanTranscript("i think i agree")).toBe("I think I agree.");
  });

  it("capitalises each sentence after a terminator", () => {
    expect(cleanTranscript("one thing. another thing. a third")).toBe(
      "One thing. Another thing. A third.",
    );
  });

  it("keeps existing terminal punctuation rather than doubling it", () => {
    expect(cleanTranscript("all done!")).toBe("All done!");
  });

  it("removes the space before punctuation that STT often leaves", () => {
    expect(cleanTranscript("yes , indeed")).toBe("Yes, indeed.");
  });

  it("returns an empty string for blank input", () => {
    expect(cleanTranscript("   ")).toBe("");
  });
});

describe("appendSegment", () => {
  it("starts the transcript from the first segment", () => {
    expect(appendSegment("", "hello there")).toBe("Hello there.");
  });

  it("appends a cleaned segment to the running transcript", () => {
    expect(appendSegment("Hello there.", "how are you")).toBe(
      "Hello there. How are you.",
    );
  });

  it("leaves the transcript untouched for an empty segment", () => {
    expect(appendSegment("Hello there.", "  ")).toBe("Hello there.");
  });
});
