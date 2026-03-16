// src/main.js
import { createAmoeba } from "./amoeba.js";
import { createStateMachine, STATES } from "./state-machine.js";
import { createMovement } from "./movement.js";
import { createInteraction } from "./interaction.js";

const WINDOW_SIZE = 120;
const IDLE_TO_WALK_MIN_REST = 3000;
const IDLE_TO_WALK_MAX_REST = 15000;
const IDLE_TO_WALK_MIN_EXPLORE = 1000;
const IDLE_TO_WALK_MAX_EXPLORE = 3000;
const SLEEP_TIMEOUT = 30000;
const REST_WAKE_TIMEOUT = 180000; // 3 minutes — auto wake from rest sleep
const EXPLORE_FATIGUE_TIMEOUT = 180000; // 3 minutes
const BRIGHTNESS_THRESHOLD = 128;
const COLOR_POLL_INTERVAL = 500;
const SURPRISE_DURATION = 750;
const DROP_ANIM_DURATION = 400;
const WAKING_BODY_DURATION = 1200;
const WAKING_MOUTH_PAUSE = 700;
const WAKING_DURATION = WAKING_BODY_DURATION + WAKING_MOUTH_PAUSE;

let invoke;
try {
  const api = await import("@tauri-apps/api/core");
  invoke = api.invoke;
} catch {
  invoke = async (cmd, args) => {
    console.log(`[mock invoke] ${cmd}`, args);
    if (cmd === "get_screen_size") return { width: 1920, height: 1080 };
    if (cmd === "get_screen_color") return { brightness: 200, top: 200, right: 200, bottom: 200, left: 200 };
  };
}

let listen;
try {
  const events = await import("@tauri-apps/api/event");
  listen = events.listen;
} catch {
  listen = async () => {};
}

async function main() {
  const svg = document.getElementById("mascot-svg");
  const sm = createStateMachine();

  const { width: screenW, height: screenH } = await invoke("get_screen_size");
  const mov = createMovement(screenW, screenH, WINDOW_SIZE);
  const amoeba = createAmoeba(svg);
  const interaction = createInteraction(svg, sm);

  await invoke("move_window", { x: mov.position.x, y: mov.position.y });

  let speedMultiplier = 1;
  let dropStartTime = 0;
  let wakingStartTime = 0;

  // Mode system
  let mode = "rest"; // "rest" or "explore"
  let brightness = 200;
  let dirBrightness = { top: 200, right: 200, bottom: 200, left: 200 };
  let exploreModeStart = 0;
  let exploreFatigueTimer = null;

  let idleTimer = null;
  let surpriseTimer = null;
  let dropTimer = null;
  let wakingTimer = null;
  let restWakeTimer = null;
  let lastTime = performance.now();
  let frameCount = 0;

  function resetIdleTimer() {
    clearTimeout(idleTimer);
    const min = mode === "explore" ? IDLE_TO_WALK_MIN_EXPLORE : IDLE_TO_WALK_MIN_REST;
    const max = mode === "explore" ? IDLE_TO_WALK_MAX_EXPLORE : IDLE_TO_WALK_MAX_REST;
    const delay = min + Math.random() * (max - min);
    idleTimer = setTimeout(() => sm.trigger("startWalking"), delay);
  }

  // Sleep timer: accumulates time in rest mode without mouse nearby
  let sleepAccumulated = 0; // ms accumulated
  let sleepLastTick = Date.now();
  let sleepPaused = false; // paused when mouse is near or in explore mode

  function resetSleepAccumulator() {
    sleepAccumulated = 0;
    sleepLastTick = Date.now();
  }

  function tickSleepAccumulator() {
    if (sleepPaused || mode !== "rest") return;
    if (sm.state === STATES.SLEEPING || sm.state === STATES.WAKING) return;
    const now = Date.now();
    sleepAccumulated += now - sleepLastTick;
    sleepLastTick = now;
    if (sleepAccumulated >= SLEEP_TIMEOUT && mode === "rest") {
      sleepAccumulated = 0;
      sm.trigger("sleepTimeout");
    }
  }

  // Tick the accumulator on the color poll interval (500ms)
  // (integrated into the existing setInterval below)

  sm.onTransition((state, prev) => {
    clearTimeout(idleTimer);
    clearTimeout(surpriseTimer);
    clearTimeout(dropTimer);
    clearTimeout(wakingTimer);
    clearTimeout(restWakeTimer);
    // NOTE: sleep accumulator is not cleared here — it runs independently

    switch (state) {
      case STATES.IDLE:
        amoeba.setNoiseParams(8, 1);
        resetIdleTimer();
        // Reset explore fatigue timer when waking from sleep in explore mode
        if (mode === "explore" && prev === STATES.WAKING) {
          exploreModeStart = Date.now();
          clearTimeout(exploreFatigueTimer);
          exploreFatigueTimer = setTimeout(() => {
            sm.trigger("sleepTimeout");
          }, EXPLORE_FATIGUE_TIMEOUT);
        }
        break;
      case STATES.WALKING:
        amoeba.setNoiseParams(10, 1.5);
        if (prev === STATES.SURPRISED) {
          const mouse = interaction.getLastMouseScreen();
          mov.fleeFrom(mouse.x, mouse.y);
        } else if (mode === "explore") {
          mov.pickDestinationTowardLight(dirBrightness);
        } else {
          mov.pickDestination();
        }
        break;
      case STATES.SLEEPING:
        amoeba.setNoiseParams(6, 0.4);
        clearTimeout(exploreFatigueTimer); // stop fatigue timer while sleeping
        // In rest mode, auto wake after 3 minutes
        if (mode === "rest") {
          restWakeTimer = setTimeout(() => {
            sm.trigger("click"); // → waking → idle
          }, REST_WAKE_TIMEOUT);
        }
        break;
      case STATES.SURPRISED:
        amoeba.setNoiseParams(15, 3);
        surpriseTimer = setTimeout(() => {
          sm.trigger("fleeStart");
        }, SURPRISE_DURATION);
        break;
      case STATES.WAKING:
        wakingStartTime = performance.now();
        amoeba.setNoiseParams(6, 0.4);
        wakingTimer = setTimeout(() => {
          sm.trigger("wakeComplete");
        }, WAKING_DURATION);
        break;
      case STATES.HAPPY:
        amoeba.setNoiseParams(6, 1.2);
        break;
      case STATES.DRAGGED:
        amoeba.setNoiseParams(15, 3);
        break;
      case STATES.DROPPED:
        dropStartTime = performance.now();
        dropTimer = setTimeout(() => {
          sm.trigger("dropAnimEnd");
        }, DROP_ANIM_DURATION);
        break;
    }
  });

  // Mouse proximity controls sleep accumulator
  interaction.onMouseNear = () => {
    sleepPaused = true;
    resetSleepAccumulator(); // mouse is near — reset accumulated time
  };
  interaction.onMouseAway = () => {
    sleepPaused = false;
    sleepLastTick = Date.now(); // restart ticking from now
  };

  // Drag handling: move window to follow mouse
  interaction.onDragMove = async (screenX, screenY) => {
    const x = screenX - WINDOW_SIZE / 2;
    const y = screenY - WINDOW_SIZE / 2;
    await invoke("move_window", { x, y });
    mov.position.x = x;
    mov.position.y = y;
  };

  // Keyboard shortcut: 's' to force sleep
  window.addEventListener("keydown", (e) => {
    if (e.key === "s") {
      sm.trigger("sleepTimeout");
    }
  });


  // Tray event listener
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

  // Poll for display size changes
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

  // Color polling and mode system
  function switchMode(newMode) {
    if (newMode === mode) return;
    const prevMode = mode;
    mode = newMode;

    if (newMode === "explore") {
      // Enter explore mode — sleep accumulator pauses (handled by tickSleepAccumulator)
      exploreModeStart = Date.now();
      exploreFatigueTimer = setTimeout(() => {
        // Fatigued — force sleep
        sm.trigger("sleepTimeout");
      }, EXPLORE_FATIGUE_TIMEOUT);
      mov.setSpeedMultiplier(speedMultiplier * 1.5);
    } else {
      // Enter rest mode — sleep accumulator resumes ticking
      clearTimeout(exploreFatigueTimer);
      mov.setSpeedMultiplier(speedMultiplier * 0.6);
      sleepLastTick = Date.now(); // resume ticking from now
    }

    // If sleeping in rest mode and it becomes dark → wake up
    if (newMode === "explore" && sm.state === STATES.SLEEPING) {
      sm.trigger("click"); // → waking
    }

    // 50% chance to flee back the way we came when entering dark area
    if (newMode === "explore" && prevMode === "rest" && Math.random() < 0.5) {
      if (sm.state === STATES.WALKING && mov.destination) {
        // Reverse: go opposite direction from current destination
        const dx = mov.position.x - mov.destination.x;
        const dy = mov.position.y - mov.destination.y;
        const dist = Math.hypot(dx, dy) || 1;
        mov.fleeFrom(mov.position.x - dx / dist * 100, mov.position.y - dy / dist * 100);
      }
    }
  }

  const MODE_SWITCH_THRESHOLD = 3; // consecutive polls needed to switch mode
  let pendingMode = mode;
  let pendingModeCount = 0;

  setInterval(async () => {
    const color = await invoke("get_screen_color", {
      x: mov.position.x,
      y: mov.position.y,
    });
    brightness = color.brightness;
    dirBrightness = { top: color.top, right: color.right, bottom: color.bottom, left: color.left };

    // Update line color (immediate, no hysteresis needed)
    amoeba.setColor(brightness < BRIGHTNESS_THRESHOLD ? "#e0e0e0" : "#000");

    // Mode switch with hysteresis: 3 consecutive polls (1.5s)
    const detectedMode = brightness < BRIGHTNESS_THRESHOLD ? "explore" : "rest";
    if (detectedMode === pendingMode) {
      pendingModeCount++;
    } else {
      pendingMode = detectedMode;
      pendingModeCount = 1;
    }
    if (pendingModeCount >= MODE_SWITCH_THRESHOLD && detectedMode !== mode) {
      switchMode(detectedMode);
    }

    // Tick sleep accumulator (always runs)
    tickSleepAccumulator();
  }, COLOR_POLL_INTERVAL);

  // Start idle
  resetIdleTimer();

  // Animation loop
  function loop(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    frameCount++;

    if (sm.state === STATES.SLEEPING && frameCount % 3 !== 0) {
      requestAnimationFrame(loop);
      return;
    }

    if (sm.state === STATES.WALKING) {
      mov.update(dt);
      mov.clamp();
      invoke("move_window", { x: mov.position.x, y: mov.position.y });

      if (mov.hasArrived()) {
        sm.trigger("arrive");
      }
    }

    let offsetY = 0;
    let scaleX = 1;
    let scaleY = 1;

    if (sm.state === STATES.DRAGGED) {
      scaleX = 0.6;
      scaleY = 0.8;
    } else if (sm.state === STATES.SLEEPING) {
      const breath = Math.sin((amoeba.time + 1) * 0.04) * 0.5 + 0.5; // 0~1, predict next time to match render()
      scaleY = 0.4 + breath * 0.25;
      scaleX = 1.4 - breath * 0.2;
    } else if (sm.state === STATES.WAKING) {
      const elapsed = now - wakingStartTime;
      const bodyT = Math.min(elapsed / WAKING_BODY_DURATION, 1);
      // First half: stay flat with -- eyes. Second half: body restores. Then mouth pause.
      if (bodyT < 0.5) {
        scaleY = 0.5;
        scaleX = 1.3;
      } else {
        const restore = (bodyT - 0.5) * 2; // 0~1 over second half
        scaleY = 0.5 + restore * 0.5;
        scaleX = 1.3 - restore * 0.3;
      }
    } else if (sm.state === STATES.DROPPED) {
      const elapsed = now - dropStartTime;
      const t = Math.min(elapsed / DROP_ANIM_DURATION, 1);
      scaleX = 1 + (1 - t) * 0.3;
      scaleY = 0.6 + t * 0.4;
    }

    let dirX = 0, dirY = 0;
    if (sm.state === STATES.WALKING && mov.destination) {
      const dx = mov.destination.x - mov.position.x;
      const dy = mov.destination.y - mov.position.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) { dirX = dx / dist; dirY = dy / dist; }
    }

    // Waking progress for mouth timing
    let wakingProgress = 0;
    if (sm.state === STATES.WAKING) {
      wakingProgress = Math.min((now - wakingStartTime) / WAKING_DURATION, 1);
    }

    amoeba.render(sm.state, offsetY, scaleX, scaleY, dirX, dirY, wakingProgress);
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

main();
