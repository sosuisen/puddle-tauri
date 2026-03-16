import { describe, it, expect } from "vitest";
import { createNoise2D } from "../perlin.js";

describe("perlin noise", () => {
  it("returns values between -1 and 1", () => {
    const noise = createNoise2D(42);
    for (let i = 0; i < 100; i++) {
      const val = noise(i * 0.1, i * 0.1);
      expect(val).toBeGreaterThanOrEqual(-1);
      expect(val).toBeLessThanOrEqual(1);
    }
  });
  it("is deterministic with same seed", () => {
    const noise1 = createNoise2D(42);
    const noise2 = createNoise2D(42);
    expect(noise1(0.5, 0.5)).toBe(noise2(0.5, 0.5));
  });
  it("produces different values with different seeds", () => {
    const noise1 = createNoise2D(42);
    const noise2 = createNoise2D(99);
    expect(noise1(0.5, 0.5)).not.toBe(noise2(0.5, 0.5));
  });
  it("varies smoothly (adjacent samples are close)", () => {
    const noise = createNoise2D(42);
    const a = noise(1.0, 1.0);
    const b = noise(1.01, 1.0);
    expect(Math.abs(a - b)).toBeLessThan(0.1);
  });
});
