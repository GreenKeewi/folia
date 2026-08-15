import { beforeEach, describe, expect, it, vi } from "vitest";
import { isEmailInvited, NOT_INVITED_MESSAGE } from "./invite";

const maybeSingle = vi.fn();
const eq = vi.fn(() => ({ maybeSingle }));
const select = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ select }));
const supabase = { from } as never;

describe("isEmailInvited", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns invited: true for status 'invited'", async () => {
    maybeSingle.mockResolvedValue({ data: { status: "invited" }, error: null });

    const result = await isEmailInvited(supabase, "Nadia@Example.com");

    expect(from).toHaveBeenCalledWith("waitlist");
    expect(eq).toHaveBeenCalledWith("email", "nadia@example.com");
    expect(result).toEqual({ invited: true, error: null });
  });

  it("returns invited: true for status 'active'", async () => {
    maybeSingle.mockResolvedValue({ data: { status: "active" }, error: null });

    const result = await isEmailInvited(supabase, "nadia@example.com");

    expect(result).toEqual({ invited: true, error: null });
  });

  it("returns invited: false for status 'pending'", async () => {
    maybeSingle.mockResolvedValue({ data: { status: "pending" }, error: null });

    const result = await isEmailInvited(supabase, "nadia@example.com");

    expect(result).toEqual({ invited: false, error: null });
  });

  it("returns invited: false when there is no waitlist row", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });

    const result = await isEmailInvited(supabase, "stranger@example.com");

    expect(result).toEqual({ invited: false, error: null });
  });

  it("propagates lookup errors", async () => {
    const lookupError = { code: "42P01", message: "relation does not exist" };
    maybeSingle.mockResolvedValue({ data: null, error: lookupError });

    const result = await isEmailInvited(supabase, "nadia@example.com");

    expect(result).toEqual({ invited: false, error: lookupError });
  });

  it("exports a human-readable not-invited message", () => {
    expect(NOT_INVITED_MESSAGE).toMatch(/invite/i);
  });
});
