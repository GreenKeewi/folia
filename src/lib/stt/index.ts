import { createGroqProvider } from "./groq";
import { createSpeechmaticsProvider } from "./speechmatics";
import type { SttProvider } from "./types";

export { startSttSession } from "./fallback";
export { createGroqProvider } from "./groq";
export { createSpeechmaticsProvider } from "./speechmatics";
export * from "./types";
export type { FallbackHandlers } from "./fallback";

const SPEECHMATICS_TOKEN_ENDPOINT = "/api/stt/speechmatics-token";

/**
 * Provider chain in cost order: Speechmatics free tier first, then Groq's free
 * tier, then paid Groq only once the free allowances are spent.
 */
export function defaultSttProviders(): SttProvider[] {
  return [
    createSpeechmaticsProvider({ fetchToken: fetchSpeechmaticsToken }),
    createGroqProvider({ tier: "free" }),
    createGroqProvider({ tier: "paid" }),
  ];
}

async function fetchSpeechmaticsToken() {
  const response = await fetch(SPEECHMATICS_TOKEN_ENDPOINT, {
    method: "POST",
  });
  if (!response.ok) {
    throw new Error(`Token request failed with status ${response.status}`);
  }
  return (await response.json()) as { token: string; url: string };
}
