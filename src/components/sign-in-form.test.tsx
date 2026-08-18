import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SignInForm } from "./sign-in-form";

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("SignInForm", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders an email field and a submit button", () => {
    render(<SignInForm />);

    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /send sign-in link/i }),
    ).toBeInTheDocument();
  });

  it("posts the typed email to the request-signin endpoint and shows success", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(jsonResponse(200, { ok: true }));

    render(<SignInForm />);

    await user.type(screen.getByLabelText(/email address/i), "nadia@example.com");
    await user.click(screen.getByRole("button", { name: /send sign-in link/i }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith("/api/auth/request-signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "nadia@example.com" }),
      });
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      /check your inbox/i,
    );
  });

  it("does not submit an obviously invalid email", async () => {
    const user = userEvent.setup();

    render(<SignInForm />);

    await user.type(screen.getByLabelText(/email address/i), "not-an-email");
    await user.click(screen.getByRole("button", { name: /send sign-in link/i }));

    expect(fetch).not.toHaveBeenCalled();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /valid email address/i,
    );
  });

  it("shows the not-invited message when the server rejects with 403", async () => {
    const user = userEvent.setup();
    const error =
      "That email doesn't have an invite yet. Join the waitlist and we'll be in touch.";
    vi.mocked(fetch).mockResolvedValue(jsonResponse(403, { error }));

    render(<SignInForm />);

    await user.type(screen.getByLabelText(/email address/i), "stranger@example.com");
    await user.click(screen.getByRole("button", { name: /send sign-in link/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(error);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows a network error message when fetch rejects", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockRejectedValue(new Error("offline"));

    render(<SignInForm />);

    await user.type(screen.getByLabelText(/email address/i), "nadia@example.com");
    await user.click(screen.getByRole("button", { name: /send sign-in link/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /couldn't reach the server/i,
    );
  });

  it("disables the form while the request is pending", async () => {
    const user = userEvent.setup();
    let resolveFetch: (value: Response) => void = () => {};
    vi.mocked(fetch).mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    render(<SignInForm />);

    await user.type(screen.getByLabelText(/email address/i), "nadia@example.com");
    await user.click(screen.getByRole("button", { name: /send sign-in link/i }));

    const button = await screen.findByRole("button", { name: /sending/i });
    expect(button).toBeDisabled();
    expect(screen.getByLabelText(/email address/i)).toBeDisabled();

    resolveFetch(jsonResponse(200, { ok: true }));

    expect(await screen.findByRole("status")).toBeInTheDocument();
  });

  it("surfaces an error passed in from the auth callback redirect", () => {
    render(<SignInForm initialError="That sign-in link has expired." />);

    expect(screen.getByRole("alert")).toHaveTextContent(/expired/i);
  });

  it("hides the passkey button by default", () => {
    render(<SignInForm />);

    expect(
      screen.queryByRole("button", { name: /sign in with passkey/i }),
    ).not.toBeInTheDocument();
  });

  it("shows the passkey button when showPasskey is true", () => {
    render(<SignInForm showPasskey />);

    expect(
      screen.getByRole("button", { name: /sign in with passkey/i }),
    ).toBeInTheDocument();
  });
});
