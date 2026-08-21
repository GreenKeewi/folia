import { describe, expect, it } from "vitest";
import { titleFromFilename } from "./upload-file";

describe("titleFromFilename", () => {
  it("strips the extension", () => {
    expect(titleFromFilename("lecture.mp3")).toBe("lecture");
  });

  it("replaces underscores and hyphens with spaces", () => {
    expect(titleFromFilename("econ_101-lecture_4.m4a")).toBe("econ 101 lecture 4");
  });

  it("preserves spaces already in the filename", () => {
    expect(titleFromFilename("Econ 101 - Lecture 4.mp3")).toBe("Econ 101   Lecture 4");
  });

  it("falls back to a generic label when nothing meaningful remains", () => {
    expect(titleFromFilename(".mp3")).toBe("Uploaded audio");
    expect(titleFromFilename("___.wav")).toBe("Uploaded audio");
  });
});
