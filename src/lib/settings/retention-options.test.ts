import { describe, expect, it } from "vitest";
import { RETENTION_DAYS, RETENTION_OPTIONS } from "./retention-options";

describe("retention-options", () => {
  it("exposes a fixed, ordered set of retention choices", () => {
    expect(RETENTION_OPTIONS).toEqual([
      { days: 7, label: "7 days" },
      { days: 30, label: "30 days" },
      { days: 90, label: "90 days" },
      { days: 0, label: "Never" },
    ]);
  });

  it("derives RETENTION_DAYS from RETENTION_OPTIONS in the same order", () => {
    expect(RETENTION_DAYS).toEqual([7, 30, 90, 0]);
    expect(RETENTION_DAYS).toEqual(
      RETENTION_OPTIONS.map((option) => option.days),
    );
  });

  it("includes 0 as the 'Never' sentinel, not a missing/undefined value", () => {
    expect(RETENTION_DAYS).toContain(0);
    const never = RETENTION_OPTIONS.find((o) => o.label === "Never");
    expect(never?.days).toBe(0);
  });
});
