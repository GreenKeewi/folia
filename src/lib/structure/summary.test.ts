import { describe, expect, it, vi } from "vitest";
import {
  createLiveSummarize,
  createSummaryScheduler,
  DEFAULT_SUMMARY_DEBOUNCE_MS,
  generateSummary,
  summarizeStub,
  type SummaryDeps,
} from "./summary";

describe("summarizeStub", () => {
  it("returns empty string for empty transcript", async () => {
    expect(await summarizeStub("")).toBe("");
  });

  it("condenses long transcripts to first/middle/last sentence", async () => {
    const result = await summarizeStub("One. Two. Three. Four. Five.");
    expect(result).toBe("One. Three. Five.");
  });
});

describe("createSummaryScheduler", () => {
  it("debounces pushes and only summarizes the trailing transcript", async () => {
    vi.useFakeTimers();
    const summarize = vi.fn(async (t: string) => `summary:${t}`);
    const onSummary = vi.fn();
    const scheduler = createSummaryScheduler({
      summarize,
      minWords: 1,
      onSummary,
    });

    scheduler.push("one two three four five six");
    scheduler.push("one two three four five six seven");
    await vi.advanceTimersByTimeAsync(DEFAULT_SUMMARY_DEBOUNCE_MS);

    expect(summarize).toHaveBeenCalledTimes(1);
    expect(summarize).toHaveBeenCalledWith("one two three four five six seven");
    expect(onSummary).toHaveBeenCalledWith("summary:one two three four five six seven");

    scheduler.dispose();
    vi.useRealTimers();
  });

  it("skips transcripts below minWords", async () => {
    vi.useFakeTimers();
    const summarize = vi.fn(async () => "x");
    const scheduler = createSummaryScheduler({ summarize, minWords: 50 });

    scheduler.push("too short");
    await vi.advanceTimersByTimeAsync(DEFAULT_SUMMARY_DEBOUNCE_MS);

    expect(summarize).not.toHaveBeenCalled();
    scheduler.dispose();
    vi.useRealTimers();
  });
});

function toolUseResponse(name: string, input: unknown) {
  return {
    content: [{ type: "tool_use", id: "tool-1", name, input }],
  };
}

describe("generateSummary", () => {
  it("uses the Haiku tool response for a prose mode", async () => {
    const create = vi.fn(async () =>
      toolUseResponse("write_summary", { text: "A thorough breakdown." }),
    );

    const content = await generateSummary(
      "detail",
      "Some transcript about tides.",
      { client: { create } } as unknown as SummaryDeps,
      { apiKey: "test-key" },
    );

    expect(content).toEqual({ text: "A thorough breakdown." });
  });

  it("uses the Haiku tool response for study_guide", async () => {
    const create = vi.fn(async () =>
      toolUseResponse("write_study_guide", {
        terms: [{ term: "Tide", definition: "Rise and fall of the sea." }],
        questions: [{ question: "What causes tides?", answer: "The moon." }],
      }),
    );

    const content = await generateSummary(
      "study_guide",
      "Some transcript about tides.",
      { client: { create } } as unknown as SummaryDeps,
      { apiKey: "test-key" },
    );

    expect(content.terms).toEqual([{ term: "Tide", definition: "Rise and fall of the sea." }]);
    expect(content.questions).toEqual([{ question: "What causes tides?", answer: "The moon." }]);
  });

  it("falls back to an extractive summary when there is no API key", async () => {
    const content = await generateSummary(
      "short",
      "One. Two. Three. Four.",
      {},
      { apiKey: undefined },
    );
    expect(content.text).toBeTruthy();
  });

  it("falls back when the model call throws", async () => {
    const create = vi.fn(async () => {
      throw new Error("boom");
    });

    const content = await generateSummary(
      "detail",
      "One. Two. Three.",
      { client: { create } } as unknown as SummaryDeps,
      { apiKey: "test-key" },
    );

    expect(content.text).toBeTruthy();
  });

  it("falls back when the tool response is malformed", async () => {
    const create = vi.fn(async () => toolUseResponse("write_summary", { text: "" }));

    const content = await generateSummary(
      "explainer",
      "One. Two. Three.",
      { client: { create } } as unknown as SummaryDeps,
      { apiKey: "test-key" },
    );

    expect(content.text).toBeTruthy();
  });
});

describe("createLiveSummarize", () => {
  it("calls Haiku with a small max_tokens and short system prompt", async () => {
    const create = vi.fn(async () => ({
      content: [{ type: "text", text: "Quick running summary." }],
    }));

    const summarize = createLiveSummarize(
      { client: { create } } as unknown as SummaryDeps,
      { apiKey: "test-key" },
    );

    const result = await summarize("Some transcript so far.");
    expect(result).toBe("Quick running summary.");
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ max_tokens: 160 }),
    );
  });

  it("falls back to the extractive stub on failure", async () => {
    const create = vi.fn(async () => {
      throw new Error("boom");
    });

    const summarize = createLiveSummarize(
      { client: { create } } as unknown as SummaryDeps,
      { apiKey: "test-key" },
    );

    const result = await summarize("One. Two. Three.");
    expect(result).toBeTruthy();
  });

  it("falls back to the extractive stub when there is no API key", async () => {
    const summarize = createLiveSummarize({}, { apiKey: undefined });
    const result = await summarize("One. Two. Three.");
    expect(result).toBeTruthy();
  });
});
