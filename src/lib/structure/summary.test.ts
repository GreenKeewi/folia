import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSummaryScheduler, summarizeStub } from "./summary";

/** Long enough to clear the scheduler's minimum-words threshold. */
const longTranscript = (suffix = "") =>
  `${Array.from({ length: 30 }, (_, i) => `word${i}`).join(" ")} ${suffix}`.trim();

describe("createSummaryScheduler", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("does not regenerate on every transcript update, only after the debounce window", async () => {
    const summarize = vi.fn(async () => "summary");
    const scheduler = createSummaryScheduler({ summarize, debounceMs: 4000 });

    scheduler.push(longTranscript("a"));
    scheduler.push(longTranscript("b"));
    scheduler.push(longTranscript("c"));
    await vi.advanceTimersByTimeAsync(3999);

    expect(summarize).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);

    expect(summarize).toHaveBeenCalledTimes(1);
    expect(summarize).toHaveBeenCalledWith(longTranscript("c"));
  });

  it("emits the generated summary", async () => {
    const onSummary = vi.fn();
    const scheduler = createSummaryScheduler({
      summarize: async () => "  the gist  ",
      debounceMs: 1000,
      onSummary,
    });

    scheduler.push(longTranscript());
    await vi.advanceTimersByTimeAsync(1000);

    expect(onSummary).toHaveBeenCalledWith("the gist");
  });

  it("restarts the window when new speech arrives mid-wait", async () => {
    const summarize = vi.fn(async () => "summary");
    const scheduler = createSummaryScheduler({ summarize, debounceMs: 1000 });

    scheduler.push(longTranscript("a"));
    await vi.advanceTimersByTimeAsync(900);
    scheduler.push(longTranscript("b"));
    await vi.advanceTimersByTimeAsync(900);

    expect(summarize).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(100);

    expect(summarize).toHaveBeenCalledTimes(1);
  });

  it("skips a transcript too short to be worth summarising", async () => {
    const summarize = vi.fn(async () => "summary");
    const scheduler = createSummaryScheduler({
      summarize,
      debounceMs: 100,
      minWords: 25,
    });

    scheduler.push("just a few words here");
    await vi.advanceTimersByTimeAsync(100);

    expect(summarize).not.toHaveBeenCalled();
  });

  it("does not re-summarise an unchanged transcript", async () => {
    const summarize = vi.fn(async () => "summary");
    const scheduler = createSummaryScheduler({ summarize, debounceMs: 100 });

    scheduler.push(longTranscript());
    await vi.advanceTimersByTimeAsync(100);
    scheduler.push(longTranscript());
    await vi.advanceTimersByTimeAsync(100);

    expect(summarize).toHaveBeenCalledTimes(1);
  });

  it("summarises immediately on flush without waiting out the window", async () => {
    const summarize = vi.fn(async () => "summary");
    const onSummary = vi.fn();
    const scheduler = createSummaryScheduler({
      summarize,
      debounceMs: 10_000,
      onSummary,
    });

    scheduler.push(longTranscript());
    await scheduler.flush();

    expect(summarize).toHaveBeenCalledTimes(1);
    expect(onSummary).toHaveBeenCalledWith("summary");
  });

  it("reports a failure and retries that transcript on the next push", async () => {
    const onError = vi.fn();
    const summarize = vi
      .fn()
      .mockRejectedValueOnce(new Error("model unavailable"))
      .mockResolvedValueOnce("recovered");
    const onSummary = vi.fn();
    const scheduler = createSummaryScheduler({
      summarize,
      debounceMs: 100,
      onError,
      onSummary,
    });

    scheduler.push(longTranscript());
    await vi.advanceTimersByTimeAsync(100);

    expect(onError).toHaveBeenCalledWith(expect.any(Error));

    scheduler.push(longTranscript());
    await vi.advanceTimersByTimeAsync(100);

    expect(onSummary).toHaveBeenCalledWith("recovered");
  });

  it("does nothing after dispose", async () => {
    const summarize = vi.fn(async () => "summary");
    const scheduler = createSummaryScheduler({ summarize, debounceMs: 100 });

    scheduler.push(longTranscript());
    scheduler.dispose();
    await vi.advanceTimersByTimeAsync(1000);

    expect(summarize).not.toHaveBeenCalled();
  });
});

describe("summarizeStub", () => {
  it("returns the text as-is when there is little to condense", async () => {
    expect(await summarizeStub("One thing. Two things.")).toBe(
      "One thing. Two things.",
    );
  });

  it("condenses a longer transcript to opening, middle, and closing sentences", async () => {
    expect(await summarizeStub("A one. B two. C three. D four. E five.")).toBe(
      "A one. C three. E five.",
    );
  });

  it("returns an empty string for an empty transcript", async () => {
    expect(await summarizeStub("   ")).toBe("");
  });
});
