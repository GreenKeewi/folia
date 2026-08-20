import { describe, expect, it } from "vitest";
import { peakAmplitude } from "./recorder";

function buffer(peakOffset: number): Uint8Array {
  const data = new Uint8Array(8).fill(128);
  data[0] = 128 + peakOffset;
  return data;
}

describe("peakAmplitude", () => {
  it("gates out near-silent input (idle mic hiss)", () => {
    expect(peakAmplitude(buffer(0))).toBe(0);
    expect(peakAmplitude(buffer(2))).toBe(0);
  });

  it("scales moderate input above the noise floor with gain applied", () => {
    // peak 20/128 * 1.8 ≈ 0.281
    expect(peakAmplitude(buffer(20))).toBeCloseTo((20 * 1.8) / 128, 5);
  });

  it("clamps loud input at 1", () => {
    expect(peakAmplitude(buffer(127))).toBe(1);
    expect(peakAmplitude(buffer(80))).toBe(1);
  });
});
