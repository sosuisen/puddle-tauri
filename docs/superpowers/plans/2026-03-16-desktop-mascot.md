# Desktop Mascot App Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a zen-style amoeba desktop mascot that roams freely on screen with rich emotional expressions, using Tauri v2 + SVG dynamic path manipulation.

**Architecture:** Small transparent Tauri window (120x120px) follows the amoeba as it moves. Frontend renders amoeba via SVG bezier paths with Perlin noise oscillation. State machine drives emotion transitions. IPC moves the window on desktop.

**Tech Stack:** Tauri v2, Rust, Vanilla JS, SVG, Vite, Vitest

**Spec:** `docs/superpowers/specs/2026-03-16-desktop-mascot-design.md`

---

## File Map

```
mascot/
├── src-tauri/
│   ├── src/
│   │   ├── main.rs              # Tauri entry point (auto-generated)
│   │   └── lib.rs               # IPC commands: move_window, set_window_rect, get_screen_size; tray setup
│   ├── Cargo.toml               # Tauri v2 dependencies
│   ├── tauri.conf.json          # Window config: transparent, no decorations, always-on-top, 120x120
│   ├── capabilities/default.json # Tauri v2 capability permissions
│   └── icons/                   # App icons (auto-generated)
├── src/
│   ├── index.html               # HTML shell with SVG element
│   ├── main.js                  # App bootstrap: init modules, start animation loop
│   ├── perlin.js                # Perlin noise generator (pure function, no deps)
│   ├── state-machine.js         # Emotion state machine (idle/walking/sleeping/surprised/happy/dragged/dropped)
│   ├── amoeba.js                # SVG path generation from control points + eyes
│   ├── movement.js              # Random destination, screen-space movement, wobble
│   ├── interaction.js           # Mouse event handlers → state machine triggers
│   └── style.css                # html/body transparent background, no margin
├── src/__tests__/
│   ├── perlin.test.js           # Noise output range, determinism, frequency
│   ├── state-machine.test.js    # All state transitions, priority, timers
│   └── movement.test.js         # Destination reach, screen edge clamping
├── package.json                 # Vite + Vitest + @tauri-apps/api
├── vite.config.js               # Vite config for Tauri
└── vitest.config.js             # Vitest config
```

---

## Chunk 1: Project Scaffolding & Perlin Noise

### Task 1: Scaffold Tauri v2 + Vite project

**Files:**
- Create: `package.json`, `vite.config.js`, `vitest.config.js`
- Create: `src/index.html`, `src/style.css`
- Create: `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`
- Create: `src-tauri/capabilities/default.json`

- [ ] **Step 1: Initialize npm project and install dependencies**

```bash
cd F:/tmp/mascot
npm init -y
npm install -D @tauri-apps/cli@latest vite vitest
npm install @tauri-apps/api@latest
```

- [ ] **Step 2: Create vite.config.js**

```js
// vite.config.js
import { defineConfig } from "vite";

export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: "esnext",
    minify: !process.env.TAURI_DEBUG ? "esbuild" : false,
    sourcemap: !!process.env.TAURI_DEBUG,
  },
});
```

- [ ] **Step 3: Create vitest.config.js**

```js
// vitest.config.js
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
  },
});
```

- [ ] **Step 4: Create src/index.html**

```html
<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="style.css" />
  <title>Mascot</title>
</head>
<body>
  <svg id="mascot-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  </svg>
  <script type="module" src="main.js"></script>
</body>
</html>
```

- [ ] **Step 5: Create src/style.css**

```css
/* src/style.css */
html, body {
  margin: 0;
  padding: 0;
  overflow: hidden;
  background: transparent;
}
```

- [ ] **Step 6: Create src-tauri/Cargo.toml**

```toml
[package]
name = "mascot"
version = "0.1.0"
edition = "2021"

[lib]
name = "mascot_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = ["tray-icon"] }
tauri-plugin-shell = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
```

- [ ] **Step 7: Create src-tauri/build.rs**

```rust
fn main() {
    tauri_build::build()
}
```

- [ ] **Step 8: Create src-tauri/src/main.rs**

```rust
// src-tauri/src/main.rs
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    mascot_lib::run()
}
```

- [ ] **Step 9: Create src-tauri/src/lib.rs with minimal IPC stubs**

```rust
// src-tauri/src/lib.rs
use tauri::Manager;

#[tauri::command]
fn move_window(window: tauri::Window, x: f64, y: f64) -> Result<(), String> {
    window
        .set_position(tauri::Position::Logical(tauri::LogicalPosition::new(x, y)))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_window_rect(window: tauri::Window, x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
    window
        .set_position(tauri::Position::Logical(tauri::LogicalPosition::new(x, y)))
        .map_err(|e| e.to_string())?;
    window
        .set_size(tauri::Size::Logical(tauri::LogicalSize::new(width, height)))
        .map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
struct ScreenSize {
    width: f64,
    height: f64,
}

#[tauri::command]
fn get_screen_size(window: tauri::Window) -> Result<ScreenSize, String> {
    let monitor = window.current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or("No monitor found")?;
    let size = monitor.size();
    let scale = monitor.scale_factor();
    Ok(ScreenSize {
        width: size.width as f64 / scale,
        height: size.height as f64 / scale,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            move_window,
            set_window_rect,
            get_screen_size,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

- [ ] **Step 10: Create src-tauri/tauri.conf.json**

```json
{
  "$schema": "https://raw.githubusercontent.com/nicegui/tauri-v2-schema/master/tauri-conf-schema.json",
  "productName": "mascot",
  "version": "0.1.0",
  "identifier": "com.mascot.app",
  "build": {
    "beforeDevCommand": "npm run dev",
    "devUrl": "http://localhost:1420",
    "beforeBuildCommand": "npm run build",
    "frontendDist": "../dist"
  },
  "app": {
    "withGlobalTauri": true,
    "windows": [
      {
        "label": "main",
        "title": "Mascot",
        "width": 120,
        "height": 120,
        "resizable": false,
        "decorations": false,
        "transparent": true,
        "alwaysOnTop": true,
        "skipTaskbar": true
      }
    ]
  }
}
```

- [ ] **Step 11: Create src-tauri/capabilities/default.json**

```json
{
  "identifier": "default",
  "description": "default permissions",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "shell:allow-open"
  ]
}
```

- [ ] **Step 12: Add scripts to package.json**

Update `package.json` scripts:
```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "tauri": "tauri"
  }
}
```

- [ ] **Step 13: Create placeholder src/main.js**

```js
// src/main.js
console.log("Mascot app starting...");
```

- [ ] **Step 14: Verify frontend dev server starts**

Run: `cd F:/tmp/mascot && npm run dev`
Expected: Vite dev server starts on http://localhost:1420

- [ ] **Step 15: Verify Tauri builds (first build will be slow)**

Run: `cd F:/tmp/mascot && npm run tauri dev`
Expected: Transparent 120x120 window appears. Console shows "Mascot app starting..."

- [ ] **Step 16: Commit**

```bash
git add -A
git commit -m "feat: scaffold Tauri v2 + Vite project with IPC stubs"
```

---

### Task 2: Perlin Noise Module

**Files:**
- Create: `src/perlin.js`
- Create: `src/__tests__/perlin.test.js`

- [ ] **Step 1: Write failing tests for Perlin noise**

```js
// src/__tests__/perlin.test.js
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd F:/tmp/mascot && npx vitest run src/__tests__/perlin.test.js`
Expected: FAIL — cannot find module `../perlin.js`

- [ ] **Step 3: Implement Perlin noise**

```js
// src/perlin.js
// 2D Perlin noise with seeded permutation table

function buildPermutation(seed) {
  const p = Array.from({ length: 256 }, (_, i) => i);
  // Fisher-Yates shuffle with simple LCG seed
  let s = seed;
  for (let i = 255; i > 0; i--) {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    const j = ((s >>> 0) % (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return [...p, ...p]; // double for overflow
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + t * (b - a);
}

function grad(hash, x, y) {
  const h = hash & 3;
  const u = h < 2 ? x : y;
  const v = h < 2 ? y : x;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

export function createNoise2D(seed = 0) {
  const perm = buildPermutation(seed);

  return function noise(x, y) {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);

    const aa = perm[perm[xi] + yi];
    const ab = perm[perm[xi] + yi + 1];
    const ba = perm[perm[xi + 1] + yi];
    const bb = perm[perm[xi + 1] + yi + 1];

    return lerp(
      lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u),
      lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u),
      v
    );
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd F:/tmp/mascot && npx vitest run src/__tests__/perlin.test.js`
Expected: All 4 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/perlin.js src/__tests__/perlin.test.js
git commit -m "feat: add seeded 2D Perlin noise module with tests"
```

---

## Chunk 2: State Machine & Movement

### Task 3: Emotion State Machine

**Files:**
- Create: `src/state-machine.js`
- Create: `src/__tests__/state-machine.test.js`

- [ ] **Step 1: Write failing tests for state machine**

```js
// src/__tests__/state-machine.test.js
import { describe, it, expect, beforeEach } from "vitest";
import { createStateMachine, STATES } from "../state-machine.js";

describe("state machine", () => {
  let sm;

  beforeEach(() => {
    sm = createStateMachine();
  });

  it("starts in idle state", () => {
    expect(sm.state).toBe(STATES.IDLE);
  });

  it("transitions idle -> walking", () => {
    sm.trigger("startWalking");
    expect(sm.state).toBe(STATES.WALKING);
  });

  it("transitions walking -> idle on arrival", () => {
    sm.trigger("startWalking");
    sm.trigger("arrive");
    expect(sm.state).toBe(STATES.IDLE);
  });

  it("transitions idle -> sleeping after timeout", () => {
    sm.trigger("sleepTimeout");
    expect(sm.state).toBe(STATES.SLEEPING);
  });

  it("transitions sleeping -> idle on wake", () => {
    sm.trigger("sleepTimeout");
    sm.trigger("wake");
    expect(sm.state).toBe(STATES.IDLE);
  });

  it("transitions any -> surprised on fastMouse", () => {
    sm.trigger("startWalking");
    sm.trigger("fastMouse");
    expect(sm.state).toBe(STATES.SURPRISED);
  });

  it("transitions surprised -> walking(flee)", () => {
    sm.trigger("fastMouse");
    sm.trigger("fleeStart");
    expect(sm.state).toBe(STATES.WALKING);
  });

  it("transitions any -> happy on pet", () => {
    sm.trigger("pet");
    expect(sm.state).toBe(STATES.HAPPY);
  });

  it("transitions happy -> idle on petEnd", () => {
    sm.trigger("pet");
    sm.trigger("petEnd");
    expect(sm.state).toBe(STATES.IDLE);
  });

  it("transitions any -> dragged on dragStart", () => {
    sm.trigger("dragStart");
    expect(sm.state).toBe(STATES.DRAGGED);
  });

  it("transitions dragged -> dropped on dragEnd", () => {
    sm.trigger("dragStart");
    sm.trigger("dragEnd");
    expect(sm.state).toBe(STATES.DROPPED);
  });

  it("transitions dropped -> idle on dropAnimEnd", () => {
    sm.trigger("dragStart");
    sm.trigger("dragEnd");
    sm.trigger("dropAnimEnd");
    expect(sm.state).toBe(STATES.IDLE);
  });

  it("priority: dragged > surprised", () => {
    sm.trigger("dragStart");
    sm.trigger("fastMouse");
    expect(sm.state).toBe(STATES.DRAGGED);
  });

  it("priority: surprised > happy", () => {
    sm.trigger("pet");
    sm.trigger("fastMouse");
    expect(sm.state).toBe(STATES.SURPRISED);
  });

  it("does not transition from sleeping to happy directly", () => {
    sm.trigger("sleepTimeout");
    sm.trigger("pet");
    expect(sm.state).toBe(STATES.SLEEPING);
  });

  it("reset returns to idle from any state", () => {
    sm.trigger("fastMouse");
    expect(sm.state).toBe(STATES.SURPRISED);
    sm.trigger("reset");
    expect(sm.state).toBe(STATES.IDLE);
  });

  it("reset returns to idle from dragged", () => {
    sm.trigger("dragStart");
    sm.trigger("reset");
    expect(sm.state).toBe(STATES.IDLE);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd F:/tmp/mascot && npx vitest run src/__tests__/state-machine.test.js`
Expected: FAIL — cannot find module

- [ ] **Step 3: Implement state machine**

```js
// src/state-machine.js
export const STATES = {
  IDLE: "idle",
  WALKING: "walking",
  SLEEPING: "sleeping",
  SURPRISED: "surprised",
  HAPPY: "happy",
  DRAGGED: "dragged",
  DROPPED: "dropped",
};

const TRANSITIONS = {
  [STATES.IDLE]: {
    startWalking: STATES.WALKING,
    sleepTimeout: STATES.SLEEPING,
    fastMouse: STATES.SURPRISED,
    pet: STATES.HAPPY,
    dragStart: STATES.DRAGGED,
    reset: STATES.IDLE,
  },
  [STATES.WALKING]: {
    arrive: STATES.IDLE,
    fastMouse: STATES.SURPRISED,
    pet: STATES.HAPPY,
    dragStart: STATES.DRAGGED,
    reset: STATES.IDLE,
  },
  [STATES.SLEEPING]: {
    wake: STATES.IDLE,
    reset: STATES.IDLE,
  },
  [STATES.SURPRISED]: {
    fleeStart: STATES.WALKING,
    dragStart: STATES.DRAGGED,
    reset: STATES.IDLE,
  },
  [STATES.HAPPY]: {
    petEnd: STATES.IDLE,
    fastMouse: STATES.SURPRISED,
    dragStart: STATES.DRAGGED,
    reset: STATES.IDLE,
  },
  [STATES.DRAGGED]: {
    dragEnd: STATES.DROPPED,
    reset: STATES.IDLE,
  },
  [STATES.DROPPED]: {
    dropAnimEnd: STATES.IDLE,
    reset: STATES.IDLE,
  },
};

export function createStateMachine() {
  let state = STATES.IDLE;
  const listeners = [];

  return {
    get state() {
      return state;
    },
    trigger(event) {
      const table = TRANSITIONS[state];
      if (table && event in table) {
        const prev = state;
        state = table[event];
        listeners.forEach((fn) => fn(state, prev, event));
      }
    },
    onTransition(fn) {
      listeners.push(fn);
    },
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd F:/tmp/mascot && npx vitest run src/__tests__/state-machine.test.js`
Expected: All 17 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/state-machine.js src/__tests__/state-machine.test.js
git commit -m "feat: add emotion state machine with all transitions and tests"
```

---

### Task 4: Movement System

**Files:**
- Create: `src/movement.js`
- Create: `src/__tests__/movement.test.js`

- [ ] **Step 1: Write failing tests for movement**

```js
// src/__tests__/movement.test.js
import { describe, it, expect, beforeEach } from "vitest";
import { createMovement } from "../movement.js";

describe("movement", () => {
  let mov;
  const screenW = 1920;
  const screenH = 1080;
  const windowSize = 120;

  beforeEach(() => {
    mov = createMovement(screenW, screenH, windowSize);
  });

  it("starts at screen center", () => {
    const pos = mov.position;
    expect(pos.x).toBeCloseTo((screenW - windowSize) / 2);
    expect(pos.y).toBeCloseTo((screenH - windowSize) / 2);
  });

  it("picks a random destination", () => {
    mov.pickDestination();
    const dest = mov.destination;
    expect(dest.x).toBeGreaterThanOrEqual(0);
    expect(dest.x).toBeLessThanOrEqual(screenW - windowSize);
    expect(dest.y).toBeGreaterThanOrEqual(0);
    expect(dest.y).toBeLessThanOrEqual(screenH - windowSize);
  });

  it("moves toward destination on update", () => {
    mov.pickDestination();
    const dest = { ...mov.destination };
    const startDist = Math.hypot(dest.x - mov.position.x, dest.y - mov.position.y);
    // Multiple frames to allow wobble to not dominate direction
    for (let i = 0; i < 10; i++) mov.update(1 / 60);
    const newDist = Math.hypot(dest.x - mov.position.x, dest.y - mov.position.y);
    expect(newDist).toBeLessThan(startDist);
  });

  it("reports arrived when close to destination", () => {
    mov.pickDestination();
    // Force position near destination
    mov.position.x = mov.destination.x;
    mov.position.y = mov.destination.y;
    mov.update(1 / 60);
    expect(mov.hasArrived()).toBe(true);
  });

  it("clamps position within screen bounds", () => {
    mov.position.x = -100;
    mov.position.y = -100;
    mov.clamp();
    expect(mov.position.x).toBe(0);
    expect(mov.position.y).toBe(0);
  });

  it("clamps at max edge", () => {
    mov.position.x = screenW;
    mov.position.y = screenH;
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd F:/tmp/mascot && npx vitest run src/__tests__/movement.test.js`
Expected: FAIL — cannot find module

- [ ] **Step 3: Implement movement**

```js
// src/movement.js
import { createNoise2D } from "./perlin.js";

export function createMovement(screenWidth, screenHeight, windowSize) {
  let sw = screenWidth;
  let sh = screenHeight;
  const ws = windowSize;
  const baseSpeed = 45; // px/s (middle of 30-60 range)
  let speedMultiplier = 1;
  const noise = createNoise2D(Date.now());
  let time = 0;
  const WOBBLE_FREQ = 0.005;
  const WOBBLE_AMP = 15;

  const position = {
    x: (sw - ws) / 2,
    y: (sh - ws) / 2,
  };

  let destination = null;
  const arriveThreshold = 3;

  function pickDestination() {
    destination = {
      x: Math.random() * (sw - ws),
      y: Math.random() * (sh - ws),
    };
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
    // Perpendicular wobble via Perlin noise
    const wobble = noise(time * WOBBLE_FREQ * 100, 0) * WOBBLE_AMP;
    const nx = dx / dist;
    const ny = dy / dist;
    // Perpendicular direction
    const px = -ny;
    const py = nx;
    position.x += nx * step + px * wobble * dt;
    position.y += ny * step + py * wobble * dt;
  }

  function setSpeedMultiplier(m) {
    speedMultiplier = m;
  }

  function hasArrived() {
    if (!destination) return true;
    return Math.hypot(destination.x - position.x, destination.y - position.y) < arriveThreshold;
  }

  function clamp() {
    position.x = Math.max(0, Math.min(sw - ws, position.x));
    position.y = Math.max(0, Math.min(sh - ws, position.y));
  }

  function updateScreenSize(w, h) {
    sw = w;
    sh = h;
  }

  function fleeFrom(mx, my) {
    const cx = position.x + ws / 2;
    const cy = position.y + ws / 2;
    const dx = cx - mx;
    const dy = cy - my;
    const dist = Math.hypot(dx, dy) || 1;
    const fleeDist = 200;
    destination = {
      x: position.x + (dx / dist) * fleeDist,
      y: position.y + (dy / dist) * fleeDist,
    };
    // clamp destination
    destination.x = Math.max(0, Math.min(sw - ws, destination.x));
    destination.y = Math.max(0, Math.min(sh - ws, destination.y));
  }

  return {
    position,
    get destination() { return destination; },
    pickDestination,
    update,
    hasArrived,
    clamp,
    updateScreenSize,
    fleeFrom,
    setSpeedMultiplier,
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd F:/tmp/mascot && npx vitest run src/__tests__/movement.test.js`
Expected: All 7 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/movement.js src/__tests__/movement.test.js
git commit -m "feat: add movement system with screen bounds and flee logic"
```

---

## Chunk 3: Amoeba Rendering

### Task 5: SVG Amoeba Drawing

**Files:**
- Create: `src/amoeba.js`

This module is tested visually (not unit tested). It produces SVG elements from control points.

- [ ] **Step 1: Implement amoeba renderer**

```js
// src/amoeba.js
import { createNoise2D } from "./perlin.js";

const NUM_POINTS = 10;
const BASE_RADIUS = 40;
const CENTER_X = 60;
const CENTER_Y = 60;

export function createAmoeba(svgElement) {
  const noise = createNoise2D(Math.random() * 1000);
  let time = 0;
  let noiseAmplitude = 8;
  let noiseSpeed = 1;

  // Create SVG group
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  svgElement.appendChild(group);

  // Body path
  const bodyPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  bodyPath.setAttribute("fill", "none");
  bodyPath.setAttribute("stroke", "#000");
  bodyPath.setAttribute("stroke-width", "2.5");
  bodyPath.setAttribute("stroke-linecap", "round");
  bodyPath.setAttribute("stroke-linejoin", "round");
  group.appendChild(bodyPath);

  // Left eye
  const leftEye = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  leftEye.setAttribute("fill", "#000");
  group.appendChild(leftEye);

  // Right eye
  const rightEye = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  rightEye.setAttribute("fill", "#000");
  group.appendChild(rightEye);

  // Eye closed paths (for sleeping)
  const leftEyeClosed = document.createElementNS("http://www.w3.org/2000/svg", "path");
  leftEyeClosed.setAttribute("stroke", "#000");
  leftEyeClosed.setAttribute("stroke-width", "2");
  leftEyeClosed.setAttribute("fill", "none");
  leftEyeClosed.setAttribute("visibility", "hidden");
  group.appendChild(leftEyeClosed);

  const rightEyeClosed = document.createElementNS("http://www.w3.org/2000/svg", "path");
  rightEyeClosed.setAttribute("stroke", "#000");
  rightEyeClosed.setAttribute("stroke-width", "2");
  rightEyeClosed.setAttribute("fill", "none");
  rightEyeClosed.setAttribute("visibility", "hidden");
  group.appendChild(rightEyeClosed);

  // Happy eye arcs
  const leftEyeHappy = document.createElementNS("http://www.w3.org/2000/svg", "path");
  leftEyeHappy.setAttribute("stroke", "#000");
  leftEyeHappy.setAttribute("stroke-width", "2");
  leftEyeHappy.setAttribute("fill", "none");
  leftEyeHappy.setAttribute("visibility", "hidden");
  group.appendChild(leftEyeHappy);

  const rightEyeHappy = document.createElementNS("http://www.w3.org/2000/svg", "path");
  rightEyeHappy.setAttribute("stroke", "#000");
  rightEyeHappy.setAttribute("stroke-width", "2");
  rightEyeHappy.setAttribute("fill", "none");
  rightEyeHappy.setAttribute("visibility", "hidden");
  group.appendChild(rightEyeHappy);

  function getControlPoints(centerX, centerY, radius) {
    const points = [];
    for (let i = 0; i < NUM_POINTS; i++) {
      const angle = (i / NUM_POINTS) * Math.PI * 2;
      const n = noise(
        Math.cos(angle) + time * 0.01 * noiseSpeed,
        Math.sin(angle) + time * 0.01 * noiseSpeed
      );
      const r = radius + n * noiseAmplitude;
      points.push({
        x: centerX + Math.cos(angle) * r,
        y: centerY + Math.sin(angle) * r,
      });
    }
    return points;
  }

  function pointsToPath(points) {
    const n = points.length;
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n];
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const p3 = points[(i + 2) % n];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    d += " Z";
    return d;
  }

  function setEyeState(state, eyeRadius) {
    const isCircle = state === "idle" || state === "walking" || state === "dragged" || state === "dropped";
    const isSurprised = state === "surprised";
    const isSleeping = state === "sleeping";
    const isHappy = state === "happy";

    const r = isSurprised ? eyeRadius * 1.6 : eyeRadius;

    leftEye.setAttribute("visibility", isCircle || isSurprised ? "visible" : "hidden");
    rightEye.setAttribute("visibility", isCircle || isSurprised ? "visible" : "hidden");
    leftEye.setAttribute("r", r);
    rightEye.setAttribute("r", r);

    leftEyeClosed.setAttribute("visibility", isSleeping ? "visible" : "hidden");
    rightEyeClosed.setAttribute("visibility", isSleeping ? "visible" : "hidden");

    leftEyeHappy.setAttribute("visibility", isHappy ? "visible" : "hidden");
    rightEyeHappy.setAttribute("visibility", isHappy ? "visible" : "hidden");
  }

  function render(state, offsetY = 0, scaleX = 1, scaleY = 1, dirX = 0, dirY = 0) {
    time++;
    const cx = CENTER_X;
    const cy = CENTER_Y + offsetY;
    const rx = BASE_RADIUS * scaleX;
    const ry = BASE_RADIUS * scaleY;

    // Generate body path using noise-modulated control points
    const points = getControlPoints(cx, cy, (rx + ry) / 2);
    bodyPath.setAttribute("d", pointsToPath(points));

    // Eye positions — shift toward movement direction
    const eyeOffsetX = 10;
    const eyeOffsetY = -5;
    const eyeRadius = 3;
    const gazeShift = 3; // max px to shift eyes toward direction
    const lx = cx - eyeOffsetX + dirX * gazeShift;
    const rx2 = cx + eyeOffsetX + dirX * gazeShift;
    const ey = cy + eyeOffsetY + dirY * gazeShift;

    leftEye.setAttribute("cx", lx);
    leftEye.setAttribute("cy", ey);
    rightEye.setAttribute("cx", rx2);
    rightEye.setAttribute("cy", ey);

    // Sleeping eyes: horizontal lines
    leftEyeClosed.setAttribute("d", `M ${lx - 4} ${ey} L ${lx + 4} ${ey}`);
    rightEyeClosed.setAttribute("d", `M ${rx2 - 4} ${ey} L ${rx2 + 4} ${ey}`);

    // Happy eyes: upward arcs (smile-like)
    leftEyeHappy.setAttribute("d", `M ${lx - 4} ${ey} Q ${lx} ${ey - 5} ${lx + 4} ${ey}`);
    rightEyeHappy.setAttribute("d", `M ${rx2 - 4} ${ey} Q ${rx2} ${ey - 5} ${rx2 + 4} ${ey}`);

    setEyeState(state, eyeRadius);
  }

  function setNoiseParams(amplitude, speed) {
    noiseAmplitude = amplitude;
    noiseSpeed = speed;
  }

  return {
    render,
    setNoiseParams,
    group,
  };
}
```

- [ ] **Step 2: Update src/main.js to render a static amoeba for visual test**

```js
// src/main.js
import { createAmoeba } from "./amoeba.js";

const svg = document.getElementById("mascot-svg");
const amoeba = createAmoeba(svg);

function loop() {
  amoeba.render("idle");
  requestAnimationFrame(loop);
}
loop();
```

- [ ] **Step 3: Visual test — run `npm run dev`, open browser, verify amoeba renders**

Run: `cd F:/tmp/mascot && npm run dev`
Open: http://localhost:1420
Expected: Black outlined wobbly amoeba shape with two eyes visible on white background

- [ ] **Step 4: Commit**

```bash
git add src/amoeba.js src/main.js
git commit -m "feat: add SVG amoeba renderer with eyes and emotion-based expressions"
```

---

## Chunk 4: Interaction & Main Loop Integration

### Task 6: Mouse Interaction Handler

**Files:**
- Create: `src/interaction.js`

- [ ] **Step 1: Implement interaction module**

```js
// src/interaction.js
export function createInteraction(svgElement, stateMachine) {
  let isDragging = false;
  let hoverStart = null;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let lastMouseTime = 0;
  let mouseSpeed = 0;
  let onDragMove = null;

  const HOVER_TIME = 1000;      // ms to trigger happy
  const FAST_MOUSE_SPEED = 500; // px/s to trigger surprised

  svgElement.addEventListener("mouseenter", (e) => {
    if (isDragging) return;
    // Wake from sleeping on mouse approach
    if (stateMachine.state === "sleeping") {
      stateMachine.trigger("wake");
    }
    hoverStart = Date.now();
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    lastMouseTime = Date.now();
  });

  svgElement.addEventListener("mousemove", (e) => {
    const now = Date.now();
    const dt = (now - lastMouseTime) / 1000;
    if (dt > 0) {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      mouseSpeed = Math.hypot(dx, dy) / dt;
    }
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    lastMouseTime = now;

    if (mouseSpeed >= FAST_MOUSE_SPEED) {
      stateMachine.trigger("fastMouse");
      hoverStart = null;
    } else if (hoverStart && now - hoverStart >= HOVER_TIME) {
      stateMachine.trigger("pet");
    }

    if (isDragging && onDragMove) {
      onDragMove(e.screenX, e.screenY);
    }
  });

  svgElement.addEventListener("mouseleave", () => {
    if (!isDragging) {
      hoverStart = null;
      if (stateMachine.state === "happy") {
        setTimeout(() => {
          if (stateMachine.state === "happy") {
            stateMachine.trigger("petEnd");
          }
        }, 2000);
      }
    }
  });

  svgElement.addEventListener("mousedown", (e) => {
    isDragging = true;
    hoverStart = null;
    stateMachine.trigger("dragStart");
    e.preventDefault();
  });

  window.addEventListener("mouseup", () => {
    if (isDragging) {
      isDragging = false;
      stateMachine.trigger("dragEnd");
    }
  });

  return {
    get mouseSpeed() { return mouseSpeed; },
    get isDragging() { return isDragging; },
    set onDragMove(fn) { onDragMove = fn; },
    getLastMouseScreen() { return { x: lastMouseX, y: lastMouseY }; },
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/interaction.js
git commit -m "feat: add mouse interaction handler for hover, drag, and fast-mouse detection"
```

---

### Task 7: Main Loop Integration

**Files:**
- Modify: `src/main.js` (full rewrite)

- [ ] **Step 1: Implement main.js with full animation loop**

```js
// src/main.js
import { createAmoeba } from "./amoeba.js";
import { createStateMachine, STATES } from "./state-machine.js";
import { createMovement } from "./movement.js";
import { createInteraction } from "./interaction.js";

const WINDOW_SIZE = 120;
const IDLE_TO_WALK_MIN = 3000;
const IDLE_TO_WALK_MAX = 15000;
const SLEEP_TIMEOUT = 30000;
const SURPRISE_DURATION = 500;
const DROP_ANIM_DURATION = 400;
const DRAG_WINDOW_HEIGHT = 180;

let invoke;
try {
  const api = await import("@tauri-apps/api/core");
  invoke = api.invoke;
} catch {
  // Running in browser dev mode without Tauri
  invoke = async (cmd, args) => {
    console.log(`[mock invoke] ${cmd}`, args);
    if (cmd === "get_screen_size") return { width: 1920, height: 1080 };
  };
}

async function main() {
  const svg = document.getElementById("mascot-svg");
  const sm = createStateMachine();

  // Get screen size
  const { width: screenW, height: screenH } = await invoke("get_screen_size");
  const mov = createMovement(screenW, screenH, WINDOW_SIZE);
  const amoeba = createAmoeba(svg);
  const interaction = createInteraction(svg, sm);

  // Move window to initial position
  await invoke("move_window", { x: mov.position.x, y: mov.position.y });

  let speedMultiplier = 1;

  // Timers
  let idleTimer = null;
  let sleepTimer = null;
  let surpriseTimer = null;
  let dropTimer = null;
  let lastTime = performance.now();
  let frameCount = 0;

  function resetIdleTimer() {
    clearTimeout(idleTimer);
    const delay = IDLE_TO_WALK_MIN + Math.random() * (IDLE_TO_WALK_MAX - IDLE_TO_WALK_MIN);
    idleTimer = setTimeout(() => sm.trigger("startWalking"), delay);
  }

  function resetSleepTimer() {
    clearTimeout(sleepTimer);
    sleepTimer = setTimeout(() => sm.trigger("sleepTimeout"), SLEEP_TIMEOUT);
  }

  sm.onTransition((state, prev) => {
    clearTimeout(idleTimer);
    clearTimeout(sleepTimer);
    clearTimeout(surpriseTimer);
    clearTimeout(dropTimer);

    switch (state) {
      case STATES.IDLE:
        amoeba.setNoiseParams(8, 1);
        resetIdleTimer();
        resetSleepTimer();
        break;
      case STATES.WALKING:
        amoeba.setNoiseParams(10, 1.5);
        if (prev === STATES.SURPRISED) {
          // Flee from last known mouse position
          const mouse = interaction.getLastMouseScreen();
          mov.fleeFrom(mouse.x, mouse.y);
        } else {
          mov.pickDestination();
        }
        break;
      case STATES.SLEEPING:
        amoeba.setNoiseParams(2, 0.3);
        break;
      case STATES.SURPRISED:
        amoeba.setNoiseParams(15, 3);
        surpriseTimer = setTimeout(() => {
          sm.trigger("fleeStart");
        }, SURPRISE_DURATION);
        break;
      case STATES.HAPPY:
        amoeba.setNoiseParams(6, 1.2);
        break;
      case STATES.DRAGGED:
        amoeba.setNoiseParams(5, 0.8);
        break;
      case STATES.DROPPED:
        dropTimer = setTimeout(() => {
          sm.trigger("dropAnimEnd");
        }, DROP_ANIM_DURATION);
        break;
    }
  });

  // Drag handling: move window to follow mouse
  interaction.onDragMove = async (screenX, screenY) => {
    const x = screenX - WINDOW_SIZE / 2;
    const y = screenY - DRAG_WINDOW_HEIGHT + WINDOW_SIZE / 2;
    await invoke("set_window_rect", {
      x, y,
      width: WINDOW_SIZE,
      height: DRAG_WINDOW_HEIGHT,
    });
    mov.position.x = x;
    mov.position.y = y + (DRAG_WINDOW_HEIGHT - WINDOW_SIZE);
  };

  sm.onTransition(async (state, prev) => {
    if (state === STATES.DRAGGED) {
      await invoke("set_window_rect", {
        x: mov.position.x,
        y: mov.position.y - (DRAG_WINDOW_HEIGHT - WINDOW_SIZE),
        width: WINDOW_SIZE,
        height: DRAG_WINDOW_HEIGHT,
      });
    }
    if (state === STATES.DROPPED || state === STATES.IDLE) {
      if (prev === STATES.DROPPED || prev === STATES.DRAGGED) {
        await invoke("set_window_rect", {
          x: mov.position.x,
          y: mov.position.y,
          width: WINDOW_SIZE,
          height: WINDOW_SIZE,
        });
      }
    }
  });

  // Start idle
  resetIdleTimer();
  resetSleepTimer();

  // Animation loop
  function loop(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    frameCount++;

    // Skip frames in sleeping state
    if (sm.state === STATES.SLEEPING && frameCount % 3 !== 0) {
      requestAnimationFrame(loop);
      return;
    }

    // Update movement
    if (sm.state === STATES.WALKING) {
      mov.update(dt);
      mov.clamp();
      invoke("move_window", { x: mov.position.x, y: mov.position.y });

      if (mov.hasArrived()) {
        sm.trigger("arrive");
      }
    }

    // Render amoeba
    let offsetY = 0;
    let scaleX = 1;
    let scaleY = 1;

    if (sm.state === STATES.DRAGGED) {
      offsetY = (DRAG_WINDOW_HEIGHT - WINDOW_SIZE);
      scaleX = 0.85;
      scaleY = 1.4;
    } else if (sm.state === STATES.DROPPED) {
      const progress = 1; // simplified — full squash at drop
      scaleX = 1.3;
      scaleY = 0.6;
    }

    // Compute gaze direction from movement
    let dirX = 0, dirY = 0;
    if (sm.state === STATES.WALKING && mov.destination) {
      const dx = mov.destination.x - mov.position.x;
      const dy = mov.destination.y - mov.position.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) { dirX = dx / dist; dirY = dy / dist; }
    }

    amoeba.render(sm.state, offsetY, scaleX, scaleY, dirX, dirY);
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

main();
```

- [ ] **Step 2: Visual test in browser dev mode**

Run: `cd F:/tmp/mascot && npm run dev`
Expected: Amoeba renders and wobbles. After 3-15 seconds, should start moving (in mock mode position isn't reflected, but state transitions fire in console).

- [ ] **Step 3: Test in Tauri**

Run: `cd F:/tmp/mascot && npm run tauri dev`
Expected: Small transparent window with amoeba appears. After a few seconds, starts walking around desktop. Mouse hover → happy eyes. Drag → stretches and follows. Drop → squashes and bounces back.

- [ ] **Step 4: Commit**

```bash
git add src/main.js
git commit -m "feat: integrate animation loop, state machine, movement, and drag interaction"
```

---

## Chunk 5: System Tray & Polish

### Task 8: System Tray Setup

**Files:**
- Modify: `src-tauri/src/lib.rs`
- Modify: `src-tauri/Cargo.toml` (if needed)

- [ ] **Step 1: Add system tray with menu in lib.rs**

Update the `run()` function in `src-tauri/src/lib.rs`:

```rust
// Add to lib.rs — replace the run() function
use tauri::{Manager, Emitter};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{TrayIconBuilder, TrayIconEvent, MouseButton, MouseButtonState};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            move_window,
            set_window_rect,
            get_screen_size,
        ])
        .setup(|app| {
            let quit = MenuItem::with_id(app, "quit", "終了", true, None::<&str>)?;
            let reset = MenuItem::with_id(app, "reset", "感情リセット", true, None::<&str>)?;
            let speed_up = MenuItem::with_id(app, "speed-up", "速度 ↑", true, None::<&str>)?;
            let speed_down = MenuItem::with_id(app, "speed-down", "速度 ↓", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&reset, &speed_up, &speed_down, &quit])?;

            TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(move |app, event| {
                    match event.id.as_ref() {
                        "quit" => {
                            app.exit(0);
                        }
                        "reset" | "speed-up" | "speed-down" => {
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.emit("tray-action", event.id.as_ref());
                            }
                        }
                        _ => {}
                    }
                })
                .build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

- [ ] **Step 2: Listen for tray events in frontend main.js**

Add to the top of `main()` in `src/main.js`, after invoke setup:

```js
let listen;
try {
  const events = await import("@tauri-apps/api/event");
  listen = events.listen;
} catch {
  listen = async () => {};
}

// Inside main(), after state machine setup:
await listen("tray-action", (event) => {
  if (event.payload === "reset") {
    sm.trigger("reset");
  } else if (event.payload === "speed-up") {
    speedMultiplier = Math.min(speedMultiplier * 1.5, 4);
    mov.setSpeedMultiplier(speedMultiplier);
  } else if (event.payload === "speed-down") {
    speedMultiplier = Math.max(speedMultiplier / 1.5, 0.25);
    mov.setSpeedMultiplier(speedMultiplier);
  }
});

// Poll for display size changes (Tauri has no built-in display-changed event)
let knownScreenW = screenW;
let knownScreenH = screenH;
setInterval(async () => {
  const { width, height } = await invoke("get_screen_size");
  if (width !== knownScreenW || height !== knownScreenH) {
    knownScreenW = width;
    knownScreenH = height;
    mov.updateScreenSize(width, height);
    mov.clamp();
    await invoke("move_window", { x: mov.position.x, y: mov.position.y });
  }
}, 5000);
```

- [ ] **Step 3: Test tray in Tauri**

Run: `cd F:/tmp/mascot && npm run tauri dev`
Expected: System tray icon appears. Right-click shows "感情リセット", "速度 ↑", "速度 ↓", "終了". 終了 quits app. 感情リセット returns to idle. 速度 ↑/↓ changes movement speed.

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src/lib.rs src/main.js
git commit -m "feat: add system tray with quit and emotion reset"
```

---

### Task 9: Visual Polish & Drop Animation

**Files:**
- Modify: `src/main.js` — improve drop animation with easing
- Modify: `src/amoeba.js` — add "zzz" text for sleeping

- [ ] **Step 1: Add zzz text element to amoeba.js**

Add to `createAmoeba()`, after the happy eye elements:

```js
// Zzz text for sleeping
const zzzText = document.createElementNS("http://www.w3.org/2000/svg", "text");
zzzText.setAttribute("font-size", "12");
zzzText.setAttribute("fill", "#000");
zzzText.setAttribute("font-family", "serif");
zzzText.setAttribute("visibility", "hidden");
zzzText.textContent = "zzz";
group.appendChild(zzzText);
```

In the `render()` function, add zzz positioning:

```js
// After eye state updates
zzzText.setAttribute("visibility", state === "sleeping" ? "visible" : "hidden");
if (state === "sleeping") {
  const zzzBob = Math.sin(time * 0.05) * 3;
  zzzText.setAttribute("x", cx + 20);
  zzzText.setAttribute("y", cy - 25 + zzzBob);
}
```

- [ ] **Step 2: Improve drop animation in main.js with spring easing**

Replace the simplified drop rendering in the loop with time-based easing:

```js
// At module scope:
let dropStartTime = 0;

// In the sm.onTransition callback, DROPPED case:
case STATES.DROPPED:
  dropStartTime = performance.now();
  dropTimer = setTimeout(() => {
    sm.trigger("dropAnimEnd");
  }, DROP_ANIM_DURATION);
  break;

// In the render section of the loop, replace the DROPPED branch:
} else if (sm.state === STATES.DROPPED) {
  const elapsed = now - dropStartTime;
  const t = Math.min(elapsed / DROP_ANIM_DURATION, 1);
  // Spring-like: squash then recover
  const spring = 1 + Math.sin(t * Math.PI) * 0.4;
  scaleX = 1 + (1 - t) * 0.3;   // wide then normal
  scaleY = 0.6 + t * 0.4;        // flat then normal
}
```

- [ ] **Step 3: Visual test in Tauri**

Run: `cd F:/tmp/mascot && npm run tauri dev`
Expected: Sleeping shows "zzz" floating. Drop shows squash-and-recover animation.

- [ ] **Step 4: Commit**

```bash
git add src/amoeba.js src/main.js
git commit -m "feat: add zzz animation for sleeping and spring-based drop animation"
```

---

### Task 10: Final Integration Test & Cleanup

- [ ] **Step 1: Run all unit tests**

Run: `cd F:/tmp/mascot && npx vitest run`
Expected: All tests pass (perlin, state-machine, movement)

- [ ] **Step 2: Add .gitignore**

```
node_modules/
dist/
target/
.superpowers/
```

- [ ] **Step 3: Full Tauri integration test**

Run: `cd F:/tmp/mascot && npm run tauri dev`

Verify all behaviors:
1. Amoeba appears at screen center with wobbly outline
2. After a few seconds, starts walking to random locations
3. Stops at destination, waits, walks again
4. Leave mouse away 30s → sleeping with zzz
5. Mouse hover on amoeba → happy eyes
6. Move mouse fast onto amoeba → surprised, then flees
7. Drag amoeba → stretches up, follows mouse
8. Drop → squashes flat, bounces back to normal
9. System tray → 感情リセット resets to idle
10. System tray → 終了 quits app

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "feat: complete desktop mascot app with all interactions"
```
