import { beforeEach, describe, expect, it, vi } from "vitest";

const { send, ResendCtor } = vi.hoisted(() => {
  const send = vi.fn();
  const ResendCtor = vi.fn().mockImplementation(function (this: unknown) {
    return Object.assign(this as object, { emails: { send } });
  });
  return { send, ResendCtor };
});

vi.mock("resend", () => ({
  Resend: ResendCtor,
}));

import {
  createResendClient,
  sendInviteEmail,
  sendWaitlistConfirmationEmail,
} from "./resend";

describe("createResendClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("throws when RESEND_API_KEY is missing", () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect(() => createResendClient()).toThrow("Missing RESEND_API_KEY");
  });

  it("constructs a Resend client with the API key", () => {
    vi.stubEnv("RESEND_API_KEY", "key-123");
    createResendClient();
    expect(ResendCtor).toHaveBeenCalledWith("key-123");
  });
});

describe("sendWaitlistConfirmationEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("RESEND_API_KEY", "key-123");
    vi.stubEnv("RESEND_FROM_EMAIL", "hello@folia.app");
    send.mockResolvedValue({ error: null });
  });

  it("throws when RESEND_FROM_EMAIL is missing", async () => {
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    await expect(sendWaitlistConfirmationEmail("a@b.com")).rejects.toThrow(
      "Missing RESEND_FROM_EMAIL",
    );
  });

  it("sends a waitlist confirmation email to the given address", async () => {
    await sendWaitlistConfirmationEmail("a@b.com");

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "hello@folia.app",
        to: "a@b.com",
        subject: "You're on the Folia waitlist",
      }),
    );
  });

  it("throws the Resend error message when sending fails", async () => {
    send.mockResolvedValue({ error: { message: "invalid recipient" } });

    await expect(sendWaitlistConfirmationEmail("bad")).rejects.toThrow(
      "invalid recipient",
    );
  });
});

describe("sendInviteEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("RESEND_API_KEY", "key-123");
    vi.stubEnv("RESEND_FROM_EMAIL", "hello@folia.app");
    send.mockResolvedValue({ error: null });
  });

  it("throws when RESEND_FROM_EMAIL is missing", async () => {
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    await expect(
      sendInviteEmail("a@b.com", "https://folia.app/sign-in?token=abc"),
    ).rejects.toThrow("Missing RESEND_FROM_EMAIL");
  });

  it("sends an invite email containing the sign-in URL", async () => {
    await sendInviteEmail("a@b.com", "https://folia.app/sign-in?token=abc");

    const call = send.mock.calls[0][0] as { text: string; to: string };
    expect(call.to).toBe("a@b.com");
    expect(call.text).toContain("https://folia.app/sign-in?token=abc");
  });

  it("throws the Resend error message when sending fails", async () => {
    send.mockResolvedValue({ error: { message: "rate limited" } });

    await expect(
      sendInviteEmail("a@b.com", "https://folia.app/sign-in"),
    ).rejects.toThrow("rate limited");
  });
});
