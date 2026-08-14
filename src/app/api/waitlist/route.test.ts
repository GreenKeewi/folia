import { beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn();
const from = vi.fn(() => ({ insert }));
const createServiceRoleClient = vi.fn(() => ({ from }));
const sendWaitlistConfirmationEmail = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => createServiceRoleClient(),
}));

vi.mock("@/lib/resend", () => ({
  sendWaitlistConfirmationEmail: (email: string) =>
    sendWaitlistConfirmationEmail(email),
}));

import { POST } from "./route";

function postRequest(body: unknown) {
  return new Request("http://localhost/api/waitlist", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/waitlist", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    createServiceRoleClient.mockImplementation(() => ({ from }));
    insert.mockResolvedValue({ error: null });
    sendWaitlistConfirmationEmail.mockResolvedValue(undefined);
  });

  it("stores a valid email and sends the confirmation email", async () => {
    const response = await POST(postRequest({ email: "Nadia@Example.com" }));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      email: "nadia@example.com",
    });
    expect(from).toHaveBeenCalledWith("waitlist");
    expect(insert).toHaveBeenCalledWith({ email: "nadia@example.com" });
    expect(sendWaitlistConfirmationEmail).toHaveBeenCalledWith(
      "nadia@example.com",
    );
  });

  it.each([
    ["missing @", "nadia.example.com"],
    ["missing domain dot", "nadia@example"],
    ["empty string", ""],
    ["whitespace only", "   "],
  ])("rejects an invalid email (%s) with 400", async (_label, email) => {
    const response = await POST(postRequest({ email }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Please enter a valid email address.",
    });
    expect(createServiceRoleClient).not.toHaveBeenCalled();
    expect(sendWaitlistConfirmationEmail).not.toHaveBeenCalled();
  });

  it("rejects a non-string email with 400", async () => {
    const response = await POST(postRequest({ email: 42 }));

    expect(response.status).toBe(400);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it("rejects a malformed JSON body with 400", async () => {
    const request = new Request("http://localhost/api/waitlist", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not json",
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });

  it("returns 409 when the email is already on the waitlist", async () => {
    insert.mockResolvedValue({
      error: { code: "23505", message: "duplicate key value" },
    });

    const response = await POST(postRequest({ email: "nadia@example.com" }));

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: "That email is already on the waitlist.",
    });
    expect(sendWaitlistConfirmationEmail).not.toHaveBeenCalled();
  });

  it("returns 500 when the insert fails for another reason", async () => {
    insert.mockResolvedValue({
      error: { code: "42P01", message: "relation does not exist" },
    });

    const response = await POST(postRequest({ email: "nadia@example.com" }));

    expect(response.status).toBe(500);
    expect(sendWaitlistConfirmationEmail).not.toHaveBeenCalled();
  });

  it("returns 500 when the Supabase client cannot be created", async () => {
    createServiceRoleClient.mockImplementation(() => {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
    });

    const response = await POST(postRequest({ email: "nadia@example.com" }));

    expect(response.status).toBe(500);
  });

  it("still succeeds when sending the confirmation email throws", async () => {
    sendWaitlistConfirmationEmail.mockRejectedValue(new Error("resend down"));

    const response = await POST(postRequest({ email: "nadia@example.com" }));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      email: "nadia@example.com",
    });
    expect(insert).toHaveBeenCalledWith({ email: "nadia@example.com" });
  });
});
