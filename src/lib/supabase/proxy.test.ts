import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const getUser = vi.fn();
const createServerClient = vi.fn(
  (_url: string, _key: string, _options: unknown) => ({ auth: { getUser } }),
);

vi.mock("@supabase/ssr", () => ({
  createServerClient: (url: string, key: string, options: unknown) =>
    createServerClient(url, key, options),
}));

import { updateSession } from "./proxy";

function request(path: string) {
  return new NextRequest(`http://localhost${path}`);
}

describe("updateSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
    createServerClient.mockImplementation(() => ({ auth: { getUser } }));
    getUser.mockResolvedValue({ data: { user: null } });
  });

  it("redirects an unauthenticated request for /record to the sign-up page", async () => {
    const response = await updateSession(request("/record"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/sign-up");
  });

  it("lets an authenticated request for /record through", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });

    const response = await updateSession(request("/record"));

    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBe(200);
  });

  it("redirects an authenticated visitor from the landing page to /record", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });

    const response = await updateSession(request("/"));

    expect(response.headers.get("location")).toBe("http://localhost/record");
  });

  it("lets an unauthenticated visitor see the landing page", async () => {
    const response = await updateSession(request("/"));

    expect(response.headers.get("location")).toBeNull();
  });

  it("drops query params when redirecting, so no stale state carries over", async () => {
    const response = await updateSession(request("/record?note=abc"));

    expect(response.headers.get("location")).toBe("http://localhost/sign-up");
  });

  it("passes through untouched when Supabase is not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    const response = await updateSession(request("/record"));

    expect(createServerClient).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBeNull();
  });
});
