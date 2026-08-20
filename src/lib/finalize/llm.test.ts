import { describe, expect, it, vi } from "vitest";
import {
  resolveFinalizeOverrides,
  MAX_TRANSCRIPT_CHARS,
} from "./llm";
import {
  generateSubjectStub,
  generateSummaryStub,
  generateTagsStub,
  generateTitleStub,
} from "./generators";
import type { FinalizeInput } from "./types";

const LECTURE: FinalizeInput = {
  transcript: `
Today we are looking at the derivative. A derivative is defined as the
instantaneous rate of change of a function. First, consider a straight line,
because its slope is the same everywhere. Second, look at a curve, which means
the slope changes at every point. For example, the derivative of x squared is
two x. Therefore the derivative gives us the slope of the tangent line.
`,
};

function okResponse(content: string): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
    }),
    { status: 200 },
  );
}

function errorResponse(status: number): Response {
  return new Response("boom", { status });
}

/** A fetch that resolves immediately and records the request it served. */
function recordingFetch(content: string) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init: init ?? {} });
    return okResponse(content);
  });
  return { fetchImpl, calls };
}

describe("resolveFinalizeOverrides", () => {
  it("returns no overrides when no API key is configured", () => {
    expect(resolveFinalizeOverrides({ apiKey: undefined })).toEqual({});
  });

  it("returns title, summary, tags, and subject generators when a key is configured", () => {
    const overrides = resolveFinalizeOverrides({ apiKey: "test-key" });

    expect(Object.keys(overrides).sort()).toEqual([
      "generateSubject",
      "generateSummary",
      "generateTags",
      "generateTitle",
    ]);
  });
});

describe("LLM generators", () => {
  it("uses the LLM response for all three artifacts", async () => {
    const { fetchImpl, calls } = recordingFetch("calculus");
    const overrides = resolveFinalizeOverrides(
      { apiKey: "test-key" },
      { fetchImpl: fetchImpl as unknown as typeof fetch },
    );

    const title = await overrides.generateTitle!(LECTURE);
    const summary = await overrides.generateSummary!(LECTURE);
    const tags = await overrides.generateTags!(LECTURE);

    expect(title).toBe("Calculus");
    expect(summary).toBe("calculus");
    expect(tags).toEqual(["calculus"]);
    expect(calls.length).toBe(3);
  });

  it("sends the API key as a bearer token and never in the body", async () => {
    const { fetchImpl, calls } = recordingFetch("calculus");
    const overrides = resolveFinalizeOverrides(
      { apiKey: "secret-key-material" },
      { fetchImpl: fetchImpl as unknown as typeof fetch },
    );

    await overrides.generateTitle!(LECTURE);

    const [call] = calls;
    expect(call.url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect((call.init.headers as Record<string, string>).authorization).toBe(
      "Bearer secret-key-material",
    );
    expect(String(call.init.body)).not.toContain("secret-key-material");
  });

  it("truncates the transcript before sending it to the model", async () => {
    const { fetchImpl, calls } = recordingFetch("calculus");
    const overrides = resolveFinalizeOverrides(
      { apiKey: "test-key" },
      { fetchImpl: fetchImpl as unknown as typeof fetch },
    );

    // +1 so the slice is guaranteed to have trimmed something.
    const long: FinalizeInput = {
      transcript: "word ".repeat(MAX_TRANSCRIPT_CHARS / 5 + 1),
    };
    await overrides.generateTitle!(long);

    const body = JSON.parse(String(calls[0].init.body));
    const sent = body.messages[1].content as string;
    // The model sees the instruction + exactly the first MAX_TRANSCRIPT_CHARS
    // of the transcript — nothing more.
    expect(sent.endsWith(long.transcript.slice(0, MAX_TRANSCRIPT_CHARS))).toBe(
      true,
    );
  });

  it("cleans decorated titles: quotes, whitespace, trailing period", async () => {
    const cases: [string, string][] = [
      ['"The derivative"', "The derivative"],
      ["`Photosynthesis`", "Photosynthesis"],
      ["  Derivatives  ", "Derivatives"],
      ["The derivative.", "The derivative"],
      [
        "Calculus: a complete introduction to limits and derivatives for students",
        "Calculus: a complete introduction to limits and derivatives",
      ],
    ];
    for (const [raw, expected] of cases) {
      const { fetchImpl } = recordingFetch(raw);
      const overrides = resolveFinalizeOverrides(
        { apiKey: "test-key" },
        { fetchImpl: fetchImpl as unknown as typeof fetch },
      );
      await expect(overrides.generateTitle!(LECTURE)).resolves.toBe(expected);
    }
  });

  it("parses messy tag lists: numbering, hash prefixes, dedupe, cap", async () => {
    const { fetchImpl } = recordingFetch(
      "1. calculus, #limits, Derivatives, calculus, tangent lines, one two three four",
    );
    const overrides = resolveFinalizeOverrides(
      { apiKey: "test-key" },
      { fetchImpl: fetchImpl as unknown as typeof fetch },
    );

    const tags = await overrides.generateTags!(LECTURE);

    expect(tags).toEqual(["calculus", "limits", "Derivatives", "tangent lines"]);
  });

  it("falls back to the stub when the API returns an error status", async () => {
    const fetchImpl = vi.fn(async () => errorResponse(503));
    const overrides = resolveFinalizeOverrides(
      { apiKey: "test-key" },
      { fetchImpl: fetchImpl as unknown as typeof fetch },
    );

    const title = await overrides.generateTitle!(LECTURE);

    expect(title).toBe(await generateTitleStub(LECTURE));
  });

  it("falls back to the stub when the API returns empty content", async () => {
    const fetchImpl = vi.fn(async () => okResponse("   "));
    const overrides = resolveFinalizeOverrides(
      { apiKey: "test-key" },
      { fetchImpl: fetchImpl as unknown as typeof fetch },
    );

    const summary = await overrides.generateSummary!(LECTURE);

    expect(summary).toBe(await generateSummaryStub(LECTURE));
  });

  it("falls back to the stub when the API hangs past the timeout", async () => {
    const never = new Promise<Response>(() => {});
    const fetchImpl = vi.fn(async () => never);
    const overrides = resolveFinalizeOverrides(
      { apiKey: "test-key" },
      {
        fetchImpl: fetchImpl as unknown as typeof fetch,
        timeoutMs: 50,
      },
    );

    const tags = await overrides.generateTags!(LECTURE);

    expect(tags).toEqual(await generateTagsStub(LECTURE));
  });

  it("uses the LLM response for the subject", async () => {
    const { fetchImpl } = recordingFetch("Calculus");
    const overrides = resolveFinalizeOverrides(
      { apiKey: "test-key" },
      { fetchImpl: fetchImpl as unknown as typeof fetch },
    );

    const subject = await overrides.generateSubject!({
      ...LECTURE,
      existingSubjects: ["History"],
    });

    expect(subject).toBe("Calculus");
  });

  it("falls back to the subject stub when the API returns an error status", async () => {
    const fetchImpl = vi.fn(async () => errorResponse(503));
    const overrides = resolveFinalizeOverrides(
      { apiKey: "test-key" },
      { fetchImpl: fetchImpl as unknown as typeof fetch },
    );

    const input = { ...LECTURE, existingSubjects: ["History"] };
    const subject = await overrides.generateSubject!(input);

    expect(subject).toBe(await generateSubjectStub(input));
  });
});
