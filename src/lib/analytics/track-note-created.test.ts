import { describe, expect, it } from "vitest";
import { trackNoteCreated } from "./track-note-created";

describe("trackNoteCreated", () => {
  it("accepts a valid call without throwing (documented no-op)", () => {
    expect(() =>
      trackNoteCreated("user-1", "note-1", "2026-01-01T00:00:00Z"),
    ).not.toThrow();
  });

  it("accepts a Date instance for createdAt", () => {
    expect(() => trackNoteCreated("user-1", "note-1", new Date())).not.toThrow();
  });

  it("throws when userId is missing", () => {
    expect(() => trackNoteCreated("", "note-1", new Date())).toThrow();
  });

  it("throws when noteId is missing", () => {
    expect(() => trackNoteCreated("user-1", "", new Date())).toThrow();
  });
});
