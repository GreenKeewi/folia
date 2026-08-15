import { describe, expect, it } from "vitest";
import {
  POST_LOGIN_PATH,
  SIGN_IN_PATH,
  isProtectedPath,
  resolveAuthRedirect,
} from "./routes";

describe("isProtectedPath", () => {
  it.each(["/record", "/record/", "/record/abc123", "/notes", "/notes/abc123"])(
    "treats %s as protected",
    (pathname) => {
      expect(isProtectedPath(pathname)).toBe(true);
    },
  );

  it.each(["/", "/sign-up", "/auth/callback", "/recorder", "/records"])(
    "treats %s as public",
    (pathname) => {
      expect(isProtectedPath(pathname)).toBe(false);
    },
  );
});

describe("resolveAuthRedirect", () => {
  it("sends an unauthenticated visitor away from a protected route", () => {
    expect(
      resolveAuthRedirect({ pathname: "/record", isAuthenticated: false }),
    ).toBe(SIGN_IN_PATH);
  });

  it("lets an authenticated visitor through to a protected route", () => {
    expect(
      resolveAuthRedirect({ pathname: "/record", isAuthenticated: true }),
    ).toBeNull();
  });

  it("shows the landing page to an unauthenticated visitor at the root", () => {
    expect(
      resolveAuthRedirect({ pathname: "/", isAuthenticated: false }),
    ).toBeNull();
  });

  it("sends a signed-in visitor from the landing page to their notes gallery", () => {
    expect(
      resolveAuthRedirect({ pathname: "/", isAuthenticated: true }),
    ).toBe(POST_LOGIN_PATH);
  });

  it("sends a signed-in visitor away from the sign-up page", () => {
    expect(
      resolveAuthRedirect({ pathname: SIGN_IN_PATH, isAuthenticated: true }),
    ).toBe(POST_LOGIN_PATH);
  });

  it("lets an unauthenticated visitor reach the sign-up page", () => {
    expect(
      resolveAuthRedirect({ pathname: SIGN_IN_PATH, isAuthenticated: false }),
    ).toBeNull();
  });

  it("never redirects the auth callback, so the code exchange can complete", () => {
    expect(
      resolveAuthRedirect({
        pathname: "/auth/callback",
        isAuthenticated: false,
      }),
    ).toBeNull();
  });
});
