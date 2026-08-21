import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const updateSession = vi.fn(async (_request: NextRequest) => new Response(null, { status: 200 }));

vi.mock("@/lib/supabase/proxy", () => ({
  updateSession: (request: NextRequest) => updateSession(request),
}));

import { config, proxy } from "./proxy";

describe("proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("delegates directly to updateSession with the incoming request", async () => {
    const request = new NextRequest("http://localhost/record");

    const response = await proxy(request);

    expect(updateSession).toHaveBeenCalledWith(request);
    expect(response.status).toBe(200);
  });

  it("returns whatever updateSession produces, unmodified", async () => {
    const redirect = new Response(null, {
      status: 307,
      headers: { location: "http://localhost/sign-up" },
    });
    updateSession.mockResolvedValueOnce(redirect);

    const response = await proxy(new NextRequest("http://localhost/record"));

    expect(response).toBe(redirect);
  });

  it("excludes static assets and images from the matcher", () => {
    expect(config.matcher).toHaveLength(1);
    // Next.js evaluates matchers against pathnames that start with "/",
    // so the negative cases must use realistic leading-slash paths to be
    // meaningful. The matcher string itself is path-to-regexp syntax, but it
    // is written as a regex-compatible idiom, so this check is approximate.
    const pattern = new RegExp(`^${config.matcher[0]}$`);
    expect(pattern.test("/_next/static/chunk.js")).toBe(false);
    expect(pattern.test("/_next/image/foo.png")).toBe(false);
    expect(pattern.test("/favicon.ico")).toBe(false);
    expect(pattern.test("/logo.svg")).toBe(false);
    expect(pattern.test("/photo.png")).toBe(false);
  });

  it("includes normal app routes in the matcher", () => {
    const pattern = new RegExp(config.matcher[0]);
    expect(pattern.test("/record")).toBe(true);
    expect(pattern.test("/notes/123")).toBe(true);
  });
});
