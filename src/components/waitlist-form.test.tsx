import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WaitlistForm } from "./waitlist-form";

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("WaitlistForm", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders an email field and a submit button", () => {
    render(<WaitlistForm />);

    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /join the waitlist/i }),
    ).toBeInTheDocument();
  });

  it("posts the typed email to /api/waitlist and shows the success state", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(jsonResponse(201, { ok: true }));

    render(<WaitlistForm />);

    await user.type(screen.getByLabelText(/email address/i), "nadia@example.com");
    await user.click(screen.getByRole("button", { name: /join the waitlist/i }));

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "nadia@example.com" }),
      });
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      /you're on the list/i,
    );
  });

  it("does not submit an obviously invalid email", async () => {
    const user = userEvent.setup();

    render(<WaitlistForm />);

    await user.type(screen.getByLabelText(/email address/i), "not-an-email");
    await user.click(screen.getByRole("button", { name: /join the waitlist/i }));

    expect(fetch).not.toHaveBeenCalled();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /valid email address/i,
    );
  });

  it.each([
    [400, "Please enter a valid email address."],
    [409, "That email is already on the waitlist."],
    [500, "Something went wrong. Please try again."],
  ])("shows the server error message on %i", async (status, error) => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(jsonResponse(status, { error }));

    render(<WaitlistForm />);

    await user.type(screen.getByLabelText(/email address/i), "nadia@example.com");
    await user.click(screen.getByRole("button", { name: /join the waitlist/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(error);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows a network error message when fetch rejects", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockRejectedValue(new Error("offline"));

    render(<WaitlistForm />);

    await user.type(screen.getByLabelText(/email address/i), "nadia@example.com");
    await user.click(screen.getByRole("button", { name: /join the waitlist/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /couldn't reach the server/i,
    );
  });

  it("disables the submit button while the request is pending", async () => {
    const user = userEvent.setup();
    let resolveFetch: (value: Response) => void = () => {};
    vi.mocked(fetch).mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    render(<WaitlistForm />);

    await user.type(screen.getByLabelText(/email address/i), "nadia@example.com");
    await user.click(screen.getByRole("button", { name: /join the waitlist/i }));

    const button = await screen.findByRole("button", { name: /joining/i });
    expect(button).toBeDisabled();
    expect(screen.getByLabelText(/email address/i)).toBeDisabled();

    resolveFetch(jsonResponse(201, { ok: true }));

    expect(await screen.findByRole("status")).toBeInTheDocument();
  });
});
