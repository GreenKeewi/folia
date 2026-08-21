import { beforeEach, describe, expect, it, vi } from "vitest";

const createServerSupabaseClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

import { POST } from "./route";

function postRequest() {
  return new Request("http://localhost/auth/signout", { method: "POST" });
}

describe("POST /auth/signout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("signs the user out and redirects to sign-in", async () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    createServerSupabaseClient.mockResolvedValue({ auth: { signOut } });

    const response = await POST(postRequest());

    expect(signOut).toHaveBeenCalled();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("http://localhost/sign-up");
  });

  it("still redirects to sign-in when sign-out fails", async () => {
    createServerSupabaseClient.mockRejectedValue(new Error("network error"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const response = await POST(postRequest());

      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe("http://localhost/sign-up");
      expect(errorSpy).toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
