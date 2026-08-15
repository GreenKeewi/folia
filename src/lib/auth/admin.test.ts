import { afterEach, describe, expect, it } from "vitest";
import { isAdminEmail } from "./admin";

describe("isAdminEmail", () => {
  const originalAdminEmails = process.env.ADMIN_EMAILS;

  afterEach(() => {
    process.env.ADMIN_EMAILS = originalAdminEmails;
  });

  it("returns false when ADMIN_EMAILS is unset", () => {
    delete process.env.ADMIN_EMAILS;
    expect(isAdminEmail("anyone@example.com")).toBe(false);
  });

  it("returns false when ADMIN_EMAILS is empty", () => {
    process.env.ADMIN_EMAILS = "";
    expect(isAdminEmail("anyone@example.com")).toBe(false);
  });

  it("returns true for an email on the allowlist", () => {
    process.env.ADMIN_EMAILS = "admin@example.com, other@example.com";
    expect(isAdminEmail("admin@example.com")).toBe(true);
    expect(isAdminEmail("other@example.com")).toBe(true);
  });

  it("matches case-insensitively", () => {
    process.env.ADMIN_EMAILS = "Admin@Example.com";
    expect(isAdminEmail("admin@example.com")).toBe(true);
  });

  it("returns false for an email not on the allowlist", () => {
    process.env.ADMIN_EMAILS = "admin@example.com";
    expect(isAdminEmail("nobody@example.com")).toBe(false);
  });

  it("returns false for null/undefined email", () => {
    process.env.ADMIN_EMAILS = "admin@example.com";
    expect(isAdminEmail(null)).toBe(false);
    expect(isAdminEmail(undefined)).toBe(false);
  });
});
