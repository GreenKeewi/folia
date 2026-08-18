import { describe, expect, it, vi } from "vitest";
import { createLlmGenerators, type LlmDeps } from "./llm";
import { generateTagsStub, generateTitleStub, type Generator } from "./generators";
import type { FinalizeInput } from "./types";

type FetchCall = { url: string; init: RequestInit };

/**
 * `FinalizeOverrides` fields are all optional; the tests want the three this
 * module always provides, narrowed to non-undefined.
 */
function gen(deps: LlmDeps): {
  generateTitle: Generator<string>;
  generateSummary: Generator<string>;
  generateTags: Generator<string[]>;
} {
  const overrides = createLlmGenerators(deps);
  const { generateTitle, generateSummary, generateTags } = overrides;
  if (!generateTitle || !generateSummary || !generateTags) {
    throw new Error("createLlmGenerators must provide title, summary and tags");
  }
  return { generateTitle, generateSummary, generateTags };
}

/**
 * Builds a fetch double that records calls and hands back queued responses.
 * Each call to the returned fetch consumes one queued response.
 */
function fakeFetch(
  responses: Array<{ status?: number; body?: unknown; reject?: Error }>,
  calls: FetchCall[] = [],
): typeof fetch {
  let index = 0;
  return (async (url: string, init?: RequestInit) => {
    calls.push({ url, init: init ?? {} });
    const queued = responses[Math.min(index, responses.length - 1)];
    index += 1;
    if (queued.reject) throw queued.reject;
    return new Response(JSON.stringify(queued.body ?? {}), {
      status: queued.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

function content(text: string): unknown {
  return { choices: [{ message: { content: text } }] };
}

const LECTURE =
  "Today we are looking at the derivative. A derivative is defined as the instantaneous rate of change of a function. The derivative of x squared is two x. Therefore the derivative gives us the slope of the tangent line.";

const INPUT: FinalizeInput = { transcript: LECTURE };

function depsWith(fetchImpl: typeof fetch, apiKey = "gsk_test"): LlmDeps {
  return { apiKey, fetchImpl };
}

describe("createLlmGenerators — happy path", () => {
  it("generates a title from the LLM response, stripped of decorations", async () => {
    const calls: FetchCall[] = [];
    const fetchImpl = fakeFetch(
      [{ body: content('  "**Derivatives and tangent slopes**"  \n') }],
      calls,
    );
    const { generateTitle } = gen(depsWith(fetchImpl));

    await expect(generateTitle(INPUT)).resolves.toBe(
      "Derivatives and tangent slopes",
    );

    expect(calls[0].url).toBe("https://api.groq.com/openai/v1/chat/completions");
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get("authorization")).toBe("Bearer gsk_test");
  });

  it("falls back to the stub when the LLM returns an empty title", async () => {
    const fetchImpl = fakeFetch([{ body: content("   \n") }]);
    const { generateTitle } = gen(depsWith(fetchImpl));

    const result = await generateTitle(INPUT);
    const stub = await generateTitleStub(INPUT);
    expect(result).toBe(stub);
  });

  it("summarises, collapsing whitespace from the model output", async () => {
    const fetchImpl = fakeFetch([
      { body: content("A note about derivatives.\n\n  It covers tangent lines.") },
    ]);
    const { generateSummary } = gen(depsWith(fetchImpl));

    await expect(generateSummary(INPUT)).resolves.toBe(
      "A note about derivatives. It covers tangent lines.",
    );
  });

  it("parses tags from a JSON response and caps them at five", async () => {
    const fetchImpl = fakeFetch([
      {
        body: content(
          JSON.stringify({
            tags: ["calculus", "derivatives", "tangent lines", "slope", "limits", "extra"],
          }),
        ),
      },
    ]);
    const { generateTags } = gen(depsWith(fetchImpl));

    await expect(generateTags(INPUT)).resolves.toEqual([
      "calculus",
      "derivatives",
      "tangent lines",
      "slope",
      "limits",
    ]);
  });

  it("requests JSON mode for tags but not for title", async () => {
    const calls: FetchCall[] = [];
    const fetchImpl = fakeFetch(
      [{ body: content("T") }, { body: content('{"tags":["math"]}') }],
      calls,
    );
    const { generateTitle, generateTags } = gen(depsWith(fetchImpl));

    await generateTitle(INPUT);
    await generateTags(INPUT);

    const titleBody = JSON.parse(String(calls[0].init.body));
    const tagsBody = JSON.parse(String(calls[1].init.body));
    expect(titleBody.response_format).toBeUndefined();
    expect(tagsBody.response_format).toEqual({ type: "json_object" });
  });
});

describe("createLlmGenerators — degradation to stubs", () => {
  it("uses the stub when no API key is configured", async () => {
    const calls: FetchCall[] = [];
    const fetchImpl = fakeFetch([{ body: content("should not be called") }], calls);
    const { generateTitle, generateSummary, generateTags } = gen({ fetchImpl });

    await generateTitle(INPUT);
    await generateSummary(INPUT);
    const tags = await generateTags(INPUT);

    expect(calls).toHaveLength(0);
    expect(tags).toEqual(await generateTagsStub(INPUT));
  });

  it("falls back when the API answers an error status", async () => {
    const fetchImpl = fakeFetch([{ status: 500 }, { status: 500 }]);
    const { generateTitle } = gen(depsWith(fetchImpl));

    const result = await generateTitle(INPUT);
    expect(result).toBe(await generateTitleStub(INPUT));
  });

  it("falls back when the tags JSON is malformed", async () => {
    const fetchImpl = fakeFetch([{ body: content("not json at all") }]);
    const { generateTags } = gen(depsWith(fetchImpl));

    expect(await generateTags(INPUT)).toEqual(await generateTagsStub(INPUT));
  });

  it("falls back when tags come back as the wrong shape", async () => {
    const fetchImpl = fakeFetch([{ body: content('{"topics": ["math"]}') }]);
    const { generateTags } = gen(depsWith(fetchImpl));

    expect(await generateTags(INPUT)).toEqual(await generateTagsStub(INPUT));
  });

  it("falls back when the network rejects outright", async () => {
    const fetchImpl = fakeFetch([
      { reject: new Error("connection refused") },
      { reject: new Error("connection refused") },
    ]);
    const { generateSummary } = gen(depsWith(fetchImpl));

    const result = await generateSummary(INPUT);
    expect(result).toContain("derivative");
  });

  it("does not leak the API key into thrown errors surfaced by the pipeline", async () => {
    const fetchImpl = fakeFetch([{ status: 401 }]);
    const { generateTitle } = gen(depsWith(fetchImpl, "gsk_super_secret"));

    // The generator must not throw at all — it degrades to the stub.
    await expect(generateTitle(INPUT)).resolves.toBe(
      await generateTitleStub(INPUT),
    );
  });
});

describe("createLlmGenerators — retries", () => {
  it("retries once on a 429 and succeeds on the second attempt", async () => {
    vi.useFakeTimers();
    try {
      const calls: FetchCall[] = [];
      const fetchImpl = fakeFetch(
        [{ status: 429 }, { body: content("Retry title") }],
        calls,
      );
      const { generateTitle } = gen(depsWith(fetchImpl));

      const pending = generateTitle(INPUT);
      await vi.advanceTimersByTimeAsync(1_500);
      await expect(pending).resolves.toBe("Retry title");
      expect(calls).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not retry a 400 and falls back immediately", async () => {
    const calls: FetchCall[] = [];
    const fetchImpl = fakeFetch([{ status: 400 }], calls);
    const { generateTitle } = gen(depsWith(fetchImpl));

    await generateTitle(INPUT);
    expect(calls).toHaveLength(1);
  });
});

describe("transcript truncation", () => {
  it("sends head + tail for oversized transcripts, not the whole thing", async () => {
    const calls: FetchCall[] = [];
    const long = "word ".repeat(10_000); // 50k chars
    const fetchImpl = fakeFetch([{ body: content("Big note") }], calls);
    const { generateTitle } = gen(depsWith(fetchImpl));

    await generateTitle({ transcript: long });
    const sent = JSON.parse(String(calls[0].init.body)) as {
      messages: { content: string }[];
    };
    const prompt = sent.messages[0].content;

    expect(prompt).toContain("[… transcript truncated for length …]");
    expect(prompt.length).toBeLessThan(35_000);
  });

  it("sends short transcripts untouched", async () => {
    const calls: FetchCall[] = [];
    const fetchImpl = fakeFetch([{ body: content("Small") }], calls);
    const { generateTitle } = gen(depsWith(fetchImpl));

    await generateTitle(INPUT);
    const sent = JSON.parse(String(calls[0].init.body)) as {
      messages: { content: string }[];
    };
    expect(sent.messages[0].content).toContain(LECTURE);
  });
});
