import { beforeEach, describe, expect, it, vi } from "vitest";

const createGroqProvider = vi.fn((config: { tier: string }) => ({
  name: `groq-${config.tier}`,
}));
const createSpeechmaticsProvider = vi.fn((config: { fetchToken: () => unknown }) => ({
  name: "speechmatics",
  __fetchToken: config.fetchToken,
}));

vi.mock("./groq", () => ({
  createGroqProvider: (config: { tier: string }) => createGroqProvider(config),
}));

vi.mock("./speechmatics", () => ({
  createSpeechmaticsProvider: (config: { fetchToken: () => unknown }) =>
    createSpeechmaticsProvider(config),
}));

import { defaultSttProviders } from "./index";

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body } as Response;
}

describe("defaultSttProviders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("returns providers in cost order: speechmatics, groq-free, groq-paid", () => {
    const providers = defaultSttProviders();

    expect(providers.map((p) => p.name)).toEqual([
      "speechmatics",
      "groq-free",
      "groq-paid",
    ]);
    expect(createGroqProvider).toHaveBeenNthCalledWith(1, { tier: "free" });
    expect(createGroqProvider).toHaveBeenNthCalledWith(2, { tier: "paid" });
  });

  it("wires the speechmatics provider's fetchToken to POST the token endpoint", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ token: "jwt-1", url: "wss://sm.test" })),
    );

    const [speechmatics] = defaultSttProviders() as unknown as {
      __fetchToken: () => Promise<{ token: string; url: string }>;
    }[];

    const result = await speechmatics.__fetchToken();

    expect(fetch).toHaveBeenCalledWith("/api/stt/speechmatics-token", {
      method: "POST",
    });
    expect(result).toEqual({ token: "jwt-1", url: "wss://sm.test" });
  });

  it("throws when the token endpoint responds with a non-ok status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({}, false, 500)),
    );

    const [speechmatics] = defaultSttProviders() as unknown as {
      __fetchToken: () => Promise<{ token: string; url: string }>;
    }[];

    await expect(speechmatics.__fetchToken()).rejects.toThrow(
      "Token request failed with status 500",
    );
  });
});
