import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { HashSessionHandler } from "./hash-session-handler";
import { POST_LOGIN_PATH } from "@/lib/auth/routes";

const setSessionMock = vi.fn();

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: () => ({
    auth: { setSession: setSessionMock },
  }),
}));

function setHash(hash: string) {
  window.location.hash = hash;
}

describe("HashSessionHandler", () => {
  const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  const replaceMock = vi.fn();

  beforeEach(() => {
    setSessionMock.mockReset();
    consoleErrorSpy.mockClear();
    replaceMock.mockClear();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...window.location, replace: replaceMock },
    });
    setHash("");
  });

  it("renders nothing", () => {
    const { container } = render(<HashSessionHandler />);
    expect(container).toBeEmptyDOMElement();
  });

  it("does nothing when the hash has no access_token", () => {
    setHash("#foo=bar");
    render(<HashSessionHandler />);
    expect(setSessionMock).not.toHaveBeenCalled();
  });

  it("does nothing when access_token or refresh_token is missing", () => {
    setHash("#access_token=abc");
    render(<HashSessionHandler />);
    expect(setSessionMock).not.toHaveBeenCalled();
  });

  it("establishes the session and redirects on success", async () => {
    setSessionMock.mockResolvedValue({ error: null });
    setHash("#access_token=abc&refresh_token=def");

    render(<HashSessionHandler />);

    expect(setSessionMock).toHaveBeenCalledWith({
      access_token: "abc",
      refresh_token: "def",
    });

    await vi.waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith(POST_LOGIN_PATH);
    });
  });

  it("logs an error and does not redirect when setSession fails", async () => {
    setSessionMock.mockResolvedValue({ error: new Error("boom") });
    setHash("#access_token=abc&refresh_token=def");

    render(<HashSessionHandler />);

    await vi.waitFor(() => {
      expect(consoleErrorSpy).toHaveBeenCalled();
    });
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
