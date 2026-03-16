import { createNoise2D } from "./perlin.js";

export function createMovement(screenWidth, screenHeight, windowSize) {
  let sw = screenWidth;
  let sh = screenHeight;
  const ws = windowSize;
  const baseSpeed = 45;
  let speedMultiplier = 1;
  const noise = createNoise2D(Date.now());
  let time = 0;
  const WOBBLE_FREQ = 0.005;
  const WOBBLE_AMP = 15;

  const position = { x: (sw - ws) / 2, y: (sh - ws) / 2 };
  let destination = null;
  const arriveThreshold = 3;

  function pickDestination() {
    destination = { x: Math.random() * (sw - ws), y: Math.random() * (sh - ws) };
  }

  function update(dt) {
    if (!destination) return;
    time += dt;
    const dx = destination.x - position.x;
    const dy = destination.y - position.y;
    const dist = Math.hypot(dx, dy);
    if (dist < arriveThreshold) return;
    const speed = baseSpeed * speedMultiplier;
    const step = Math.min(speed * dt, dist);
    const wobble = noise(time * WOBBLE_FREQ * 100, 0) * WOBBLE_AMP;
    const nx = dx / dist;
    const ny = dy / dist;
    const px = -ny;
    const py = nx;
    position.x += nx * step + px * wobble * dt;
    position.y += ny * step + py * wobble * dt;
  }

  function setSpeedMultiplier(m) { speedMultiplier = m; }
  function hasArrived() { if (!destination) return true; return Math.hypot(destination.x - position.x, destination.y - position.y) < arriveThreshold; }
  function clamp() { position.x = Math.max(0, Math.min(sw - ws, position.x)); position.y = Math.max(0, Math.min(sh - ws, position.y)); }
  function updateScreenSize(w, h) { sw = w; sh = h; }

  function pickDestinationTowardLight(dirBrightness) {
    // dirBrightness: { top, right, bottom, left }
    // Bias toward the brightest direction
    const base = { x: Math.random() * (sw - ws), y: Math.random() * (sh - ws) };
    const dirs = [
      { dx: 0, dy: -1, b: dirBrightness.top },
      { dx: 1, dy: 0, b: dirBrightness.right },
      { dx: 0, dy: 1, b: dirBrightness.bottom },
      { dx: -1, dy: 0, b: dirBrightness.left },
    ];
    const brightest = dirs.reduce((a, c) => c.b > a.b ? c : a);
    const bias = 100;
    base.x += brightest.dx * bias;
    base.y += brightest.dy * bias;
    base.x = Math.max(0, Math.min(sw - ws, base.x));
    base.y = Math.max(0, Math.min(sh - ws, base.y));
    destination = base;
  }

  function fleeFrom(mx, my) {
    const cx = position.x + ws / 2;
    const cy = position.y + ws / 2;
    const dx = cx - mx;
    const dy = cy - my;
    const dist = Math.hypot(dx, dy) || 1;
    destination = { x: position.x + (dx / dist) * 200, y: position.y + (dy / dist) * 200 };
    destination.x = Math.max(0, Math.min(sw - ws, destination.x));
    destination.y = Math.max(0, Math.min(sh - ws, destination.y));
  }

  return { position, get destination() { return destination; }, pickDestination, pickDestinationTowardLight, update, hasArrived, clamp, updateScreenSize, fleeFrom, setSpeedMultiplier };
}
