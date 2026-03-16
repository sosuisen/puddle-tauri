import { describe, it, expect, beforeEach } from "vitest";
import { createMovement } from "../movement.js";

describe("movement", () => {
  let mov;
  const screenW = 1920;
  const screenH = 1080;
  const windowSize = 120;

  beforeEach(() => { mov = createMovement(screenW, screenH, windowSize); });

  it("starts at screen center", () => {
    expect(mov.position.x).toBeCloseTo((screenW - windowSize) / 2);
    expect(mov.position.y).toBeCloseTo((screenH - windowSize) / 2);
  });
  it("picks a random destination", () => {
    mov.pickDestination();
    expect(mov.destination.x).toBeGreaterThanOrEqual(0);
    expect(mov.destination.x).toBeLessThanOrEqual(screenW - windowSize);
    expect(mov.destination.y).toBeGreaterThanOrEqual(0);
    expect(mov.destination.y).toBeLessThanOrEqual(screenH - windowSize);
  });
  it("moves toward destination on update", () => {
    mov.pickDestination();
    const dest = { ...mov.destination };
    const startDist = Math.hypot(dest.x - mov.position.x, dest.y - mov.position.y);
    for (let i = 0; i < 10; i++) mov.update(1 / 60);
    const newDist = Math.hypot(dest.x - mov.position.x, dest.y - mov.position.y);
    expect(newDist).toBeLessThan(startDist);
  });
  it("reports arrived when close to destination", () => {
    mov.pickDestination();
    mov.position.x = mov.destination.x;
    mov.position.y = mov.destination.y;
    mov.update(1 / 60);
    expect(mov.hasArrived()).toBe(true);
  });
  it("clamps position within screen bounds", () => {
    mov.position.x = -100; mov.position.y = -100;
    mov.clamp();
    expect(mov.position.x).toBe(0);
    expect(mov.position.y).toBe(0);
  });
  it("clamps at max edge", () => {
    mov.position.x = screenW; mov.position.y = screenH;
    mov.clamp();
    expect(mov.position.x).toBe(screenW - windowSize);
    expect(mov.position.y).toBe(screenH - windowSize);
  });
  it("updateScreenSize updates bounds", () => {
    mov.updateScreenSize(800, 600);
    mov.position.x = 750;
    mov.clamp();
    expect(mov.position.x).toBe(800 - windowSize);
  });
});
