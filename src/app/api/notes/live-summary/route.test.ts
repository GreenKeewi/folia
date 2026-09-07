import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
}));

const originalFetch = globalThis.fetch;

function postRequest(body: unknown, raw?: string) {
  return new Request("http://localhost/api/notes/live-summary", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw ?? JSON.stringify(body),
  });
}

function okGroqResponse(content: string): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { content } }] }),
    { status: 200 },
  );
}

const LECTURE =
  "Today we are looking at the derivative. A derivative is the instantaneous " +
  "rate of change of a function, and it gives us the slope of the tangent line.";

describe("POST /api/notes/live-summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    delete process.env.GROQ_PAID_API_KEY;
    delete process.env.GROQ_API_KEY;
    globalThis.fetch = originalFetch;
  });

  it("returns 401 when not authenticated", async () => {
    getCurrentUser.mockResolvedValue(null);
    const { POST } = await import("./route");

    const response = await POST(postRequest({ transcript: LECTURE }));

    expect(response.status).toBe(401);
  });

  it("returns 400 for a missing or non-string transcript", async () => {
    const { POST } = await import("./route");

    const response = await POST(postRequest({}));

    expect(response.status).toBe(400);
  });

  it("returns an extractive summary when no API key is configured", async () => {
    const { POST } = await import("./route");

    const response = await POST(postRequest({ transcript: LECTURE }));

    expect(response.status).toBe(200);
    const { summary } = await response.json();
    expect(summary).toBeTruthy();
  });

  it("uses the LLM when a Groq key is configured", async () => {
    process.env.GROQ_API_KEY = "test-key";
    globalThis.fetch = vi.fn(async () =>
      okGroqResponse("The derivative is the slope of a curve."),
    ) as unknown as typeof fetch;
    const { POST } = await import("./route");

    const response = await POST(postRequest({ transcript: LECTURE }));

    const { summary } = await response.json();
    expect(summary).toBe("The derivative is the slope of a curve.");
  });

  it("falls back to the extractive summary when the model call fails", async () => {
    process.env.GROQ_API_KEY = "test-key";
    globalThis.fetch = vi.fn(async () => new Response("boom", { status: 503 })) as unknown as typeof fetch;
    const { POST } = await import("./route");

    const response = await POST(postRequest({ transcript: LECTURE }));

    expect(response.status).toBe(200);
    const { summary } = await response.json();
    expect(summary).toBeTruthy();
  });

  it("returns 400 for malformed JSON", async () => {
    const { POST } = await import("./route");

    const response = await POST(postRequest(null, "not json"));

    expect(response.status).toBe(400);
  });
});
