import { beforeEach, describe, expect, it, vi } from "vitest";

const createBrowserClient = vi.fn((_url: string, _key: string) => ({ mocked: true }));

vi.mock("@supabase/ssr", () => ({
  createBrowserClient: (url: string, key: string) => createBrowserClient(url, key),
}));

import { createBrowserSupabaseClient } from "./client";

describe("createBrowserSupabaseClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("throws when NEXT_PUBLIC_SUPABASE_URL is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");

    expect(() => createBrowserSupabaseClient()).toThrow(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  });

  it("throws when NEXT_PUBLIC_SUPABASE_ANON_KEY is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    expect(() => createBrowserSupabaseClient()).toThrow(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  });

  it("builds the client with the configured URL and anon key", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");

    createBrowserSupabaseClient();

    expect(createBrowserClient).toHaveBeenCalledWith(
      "http://supabase.test",
      "anon-key",
    );
  });
});
