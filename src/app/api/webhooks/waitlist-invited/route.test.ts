import { beforeEach, describe, expect, it, vi } from "vitest";

const maybeSingle = vi.fn();
const select = vi.fn(() => ({ maybeSingle }));
const is = vi.fn(() => ({ select }));
const eq = vi.fn(() => ({ is }));
const update = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ update }));
const generateLink = vi.fn();
const createServiceRoleClient = vi.fn(() => ({
  from,
  auth: { admin: { generateLink } },
}));
const sendInviteEmail = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: () => createServiceRoleClient(),
}));

vi.mock("@/lib/resend", () => ({
  sendInviteEmail: (email: string, url: string) => sendInviteEmail(email, url),
}));

import { POST } from "./route";

const SECRET = "test-webhook-secret";

function webhookRequest(
  body: unknown,
  { secret = SECRET }: { secret?: string | null } = {},
) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (secret !== null) headers["x-webhook-secret"] = secret;

  return new Request("http://localhost/api/webhooks/waitlist-invited", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

describe("POST /api/webhooks/waitlist-invited", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.WAITLIST_INVITE_WEBHOOK_SECRET = SECRET;

    createServiceRoleClient.mockImplementation(() => ({
      from,
      auth: { admin: { generateLink } },
    }));
    maybeSingle.mockResolvedValue({
      data: { email: "nadia@example.com" },
      error: null,
    });
    generateLink.mockResolvedValue({
      data: {
        properties: {
          hashed_token: "abc123",
          verification_type: "magiclink",
        },
      },
      error: null,
    });
    sendInviteEmail.mockResolvedValue(undefined);
  });

  it("claims the row, generates a link, and emails it", async () => {
    const response = await POST(webhookRequest({ record: { id: "row-1" } }));

    expect(response.status).toBe(200);
    expect(from).toHaveBeenCalledWith("waitlist");
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ invite_email_sent_at: expect.any(String) }),
    );
    expect(eq).toHaveBeenCalledWith("id", "row-1");
    expect(is).toHaveBeenCalledWith("invite_email_sent_at", null);
    expect(generateLink).toHaveBeenCalledWith({
      type: "magiclink",
      email: "nadia@example.com",
      options: { redirectTo: "http://localhost/auth/callback" },
    });
    expect(sendInviteEmail).toHaveBeenCalledWith(
      "nadia@example.com",
      "http://localhost/auth/callback?token_hash=abc123&type=magiclink",
    );
  });

  it("rejects requests without a valid webhook secret", async () => {
    const response = await POST(
      webhookRequest({ record: { id: "row-1" } }, { secret: "wrong" }),
    );

    expect(response.status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  it("rejects requests with no secret header at all", async () => {
    const response = await POST(
      webhookRequest({ record: { id: "row-1" } }, { secret: null }),
    );

    expect(response.status).toBe(401);
  });

  it("returns 401 when the server has no secret configured", async () => {
    delete process.env.WAITLIST_INVITE_WEBHOOK_SECRET;

    const response = await POST(webhookRequest({ record: { id: "row-1" } }));

    expect(response.status).toBe(401);
  });

  it("skips already-sent rows instead of re-sending", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });

    const response = await POST(webhookRequest({ record: { id: "row-1" } }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, skipped: true });
    expect(generateLink).not.toHaveBeenCalled();
    expect(sendInviteEmail).not.toHaveBeenCalled();
  });

  it("returns 400 when record.id is missing", async () => {
    const response = await POST(webhookRequest({ record: {} }));

    expect(response.status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });

  it("returns 400 on malformed JSON", async () => {
    const request = new Request("http://localhost/api/webhooks/waitlist-invited", {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-secret": SECRET },
      body: "not json",
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
  });

  it("returns 500 when claiming the row fails", async () => {
    maybeSingle.mockResolvedValue({
      data: null,
      error: { message: "db error" },
    });

    const response = await POST(webhookRequest({ record: { id: "row-1" } }));

    expect(response.status).toBe(500);
  });

  it("returns 502 when generateLink fails", async () => {
    generateLink.mockResolvedValue({
      data: null,
      error: { message: "admin api down" },
    });

    const response = await POST(webhookRequest({ record: { id: "row-1" } }));

    expect(response.status).toBe(502);
    expect(sendInviteEmail).not.toHaveBeenCalled();
  });

  it("returns 502 when sending the email fails", async () => {
    sendInviteEmail.mockRejectedValue(new Error("resend down"));

    const response = await POST(webhookRequest({ record: { id: "row-1" } }));

    expect(response.status).toBe(502);
  });
});
