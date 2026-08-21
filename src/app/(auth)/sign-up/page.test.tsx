import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const signInFormMock = vi.fn((..._args: unknown[]) => (
  <div data-testid="sign-in-form" />
));
vi.mock("@/components/sign-in-form", () => ({
  SignInForm: (...args: unknown[]) => signInFormMock(...args),
}));

import SignUpPage from "./page";

describe("sign-up page", () => {
  it("renders the invite confirmation copy and a back-to-home link", async () => {
    render(await SignUpPage({ searchParams: Promise.resolve({}) }));

    expect(
      screen.getByRole("heading", { name: /confirm your invite/i }),
    ).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /back to folia/i });
    expect(link).toHaveAttribute("href", "/");
  });

  it("passes an error from the query string through to the sign-in form", async () => {
    render(
      await SignUpPage({
        searchParams: Promise.resolve({ error: "Invite expired" }),
      }),
    );

    expect(signInFormMock).toHaveBeenCalledWith(
      expect.objectContaining({ initialError: "Invite expired" }),
      undefined,
    );
    expect(screen.getByTestId("sign-in-form")).toBeInTheDocument();
  });

  it("renders without an error when none is present in the query string", async () => {
    render(await SignUpPage({ searchParams: Promise.resolve({}) }));

    expect(signInFormMock).toHaveBeenCalledWith(
      expect.objectContaining({ initialError: undefined }),
      undefined,
    );
  });
});
