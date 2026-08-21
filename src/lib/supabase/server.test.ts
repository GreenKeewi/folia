import { beforeEach, describe, expect, it, vi } from "vitest";

const createClient = vi.fn((_url: string, _key: string, _options: unknown) => ({
  kind: "service-role",
}));
const getAll = vi.fn((): { name: string; value: string }[] => []);
const cookieSet = vi.fn();
const cookies = vi.fn(async () => ({ getAll, set: cookieSet }));
const getUser = vi.fn();
const createServerClient = vi.fn((_url: string, _key: string, options: {
  cookies: { getAll: () => unknown[]; setAll: (c: unknown[]) => void };
}) => ({
  auth: { getUser },
  __options: options,
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: (url: string, key: string, options: unknown) =>
    createClient(url, key, options),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    url: string,
    key: string,
    options: { cookies: { getAll: () => unknown[]; setAll: (c: unknown[]) => void } },
  ) => createServerClient(url, key, options),
}));

vi.mock("next/headers", () => ({
  cookies: () => cookies(),
}));

import {
  createServerSupabaseClient,
  createServiceRoleClient,
  getCurrentUser,
} from "./server";

describe("createServiceRoleClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("throws when NEXT_PUBLIC_SUPABASE_URL is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");

    expect(() => createServiceRoleClient()).toThrow(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
    );
  });

  it("throws when SUPABASE_SERVICE_ROLE_KEY is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");

    expect(() => createServiceRoleClient()).toThrow(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
    );
  });

  it("builds a client with session persistence disabled", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");

    createServiceRoleClient();

    expect(createClient).toHaveBeenCalledWith(
      "http://supabase.test",
      "service-key",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  });
});

describe("createServerSupabaseClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  });

  it("throws when NEXT_PUBLIC_SUPABASE_URL is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");

    await expect(createServerSupabaseClient()).rejects.toThrow(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  });

  it("throws when NEXT_PUBLIC_SUPABASE_ANON_KEY is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    await expect(createServerSupabaseClient()).rejects.toThrow(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
    );
  });

  it("wires getAll to the cookie store", async () => {
    getAll.mockReturnValue([{ name: "sb-token", value: "abc" }]);

    const client = (await createServerSupabaseClient()) as unknown as {
      __options: { cookies: { getAll: () => unknown[] } };
    };

    expect(client.__options.cookies.getAll()).toEqual([
      { name: "sb-token", value: "abc" },
    ]);
  });

  it("writes each cookie via setAll", async () => {
    const client = (await createServerSupabaseClient()) as unknown as {
      __options: {
        cookies: {
          setAll: (
            cookies: { name: string; value: string; options: unknown }[],
          ) => void;
        };
      };
    };

    client.__options.cookies.setAll([
      { name: "sb-token", value: "abc", options: { path: "/" } },
    ]);

    expect(cookieSet).toHaveBeenCalledWith("sb-token", "abc", { path: "/" });
  });

  it("swallows errors from setAll (Server Components can't set cookies)", async () => {
    cookieSet.mockImplementation(() => {
      throw new Error("Cookies can only be modified in a Server Action or Route Handler");
    });

    const client = (await createServerSupabaseClient()) as unknown as {
      __options: {
        cookies: {
          setAll: (
            cookies: { name: string; value: string; options: unknown }[],
          ) => void;
        };
      };
    };

    expect(() =>
      client.__options.cookies.setAll([
        { name: "sb-token", value: "abc", options: {} },
      ]),
    ).not.toThrow();
  });
});

describe("getCurrentUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  });

  it("returns the signed-in user", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });

    expect(await getCurrentUser()).toEqual({ id: "user-1" });
  });

  it("returns null when there is no session", async () => {
    getUser.mockResolvedValue({ data: { user: null } });

    expect(await getCurrentUser()).toBeNull();
  });

  it("returns null instead of throwing when Supabase is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");

    expect(await getCurrentUser()).toBeNull();
  });

  it("returns null when getUser itself throws", async () => {
    getUser.mockRejectedValue(new Error("network error"));

    expect(await getCurrentUser()).toBeNull();
  });
});
