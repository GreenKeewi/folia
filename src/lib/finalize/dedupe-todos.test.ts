import { describe, expect, it } from "vitest";
import { dedupeTodos } from "./dedupe-todos";

const texts = (todos: { text: string }[]) => todos.map((todo) => todo.text);

describe("dedupeTodos", () => {
  it("returns an empty list for no to-dos", () => {
    expect(dedupeTodos([])).toEqual([]);
  });

  it("collapses exact duplicates", () => {
    const result = dedupeTodos([
      { id: "1", text: "Email Priya about the deck" },
      { id: "2", text: "Email Priya about the deck" },
    ]);

    expect(texts(result)).toEqual(["Email Priya about the deck"]);
    expect(result[0].mergedFrom).toEqual(["1", "2"]);
  });

  it("collapses duplicates that differ only in case, punctuation or filler", () => {
    const result = dedupeTodos([
      { id: "1", text: "Email Priya about the deck." },
      { id: "2", text: "email priya about deck" },
      { id: "3", text: "Please email Priya about the deck!" },
    ]);

    expect(result).toHaveLength(1);
  });

  it("collapses near-duplicate phrasings and keeps the most detailed one", () => {
    const result = dedupeTodos([
      { id: "1", text: "Book the dentist" },
      { id: "2", text: "Book the dentist appointment for Thursday" },
    ]);

    expect(texts(result)).toEqual(["Book the dentist appointment for Thursday"]);
    expect(result[0].mergedFrom).toEqual(["1", "2"]);
  });

  it("collapses across inflected forms of the same verb", () => {
    const result = dedupeTodos([
      { id: "1", text: "Email the landlord" },
      { id: "2", text: "Emailing the landlord" },
    ]);

    expect(result).toHaveLength(1);
  });

  it("keeps genuinely distinct to-dos", () => {
    const result = dedupeTodos([
      { id: "1", text: "Email Priya about the deck" },
      { id: "2", text: "Book the dentist appointment" },
      { id: "3", text: "Renew the parking permit" },
    ]);

    expect(texts(result)).toEqual([
      "Email Priya about the deck",
      "Book the dentist appointment",
      "Renew the parking permit",
    ]);
  });

  it("does not merge to-dos that share only a common verb", () => {
    const result = dedupeTodos([
      { id: "1", text: "Email Priya about the quarterly deck" },
      { id: "2", text: "Email the landlord about the broken boiler" },
    ]);

    expect(result).toHaveLength(2);
  });

  it("preserves the order in which to-dos were first said", () => {
    const result = dedupeTodos([
      { id: "1", text: "Renew the parking permit" },
      { id: "2", text: "Book the dentist" },
      { id: "3", text: "Renew the parking permit tomorrow" },
    ]);

    expect(texts(result)).toEqual([
      "Renew the parking permit tomorrow",
      "Book the dentist",
    ]);
  });

  it("marks a merged to-do done when any member was done", () => {
    const result = dedupeTodos([
      { id: "1", text: "Book the dentist", done: false },
      { id: "2", text: "Book the dentist appointment", done: true },
    ]);

    expect(result[0].done).toBe(true);
  });

  it("keeps the trigger of the surviving phrasing", () => {
    const result = dedupeTodos([
      { id: "1", text: "Book the dentist", trigger: "i-should" },
      { id: "2", text: "Book the dentist appointment", trigger: "remind-me" },
    ]);

    expect(result[0].trigger).toBe("remind-me");
  });

  it("drops to-dos with no content words", () => {
    const result = dedupeTodos([
      { id: "1", text: "   " },
      { id: "2", text: "the a of" },
      { id: "3", text: "Renew the permit" },
    ]);

    expect(texts(result)).toEqual(["Renew the permit"]);
  });

  it("falls back to the text as provenance when ids are absent", () => {
    const result = dedupeTodos([{ text: "Renew the permit" }]);

    expect(result[0].mergedFrom).toEqual(["Renew the permit"]);
  });
});
