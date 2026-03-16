// src/main.js
import { createAmoeba } from "./amoeba.js";
import { createStateMachine, STATES } from "./state-machine.js";
import { createMovement } from "./movement.js";
import { createInteraction } from "./interaction.js";

const WINDOW_SIZE = 120;
const IDLE_TO_WALK_MIN = 3000;
const IDLE_TO_WALK_MAX = 15000;
const SLEEP_TIMEOUT = 60000;
const SURPRISE_DURATION = 750;
const DROP_ANIM_DURATION = 400;
const WAKING_BODY_DURATION = 1200;
const WAKING_MOUTH_PAUSE = 700;
const WAKING_DURATION = WAKING_BODY_DURATION + WAKING_MOUTH_PAUSE;
const DRAG_WINDOW_HEIGHT = 180;

let invoke;
try {
  const api = await import("@tauri-apps/api/core");
  invoke = api.invoke;
} catch {
  invoke = async (cmd, args) => {
    console.log(`[mock invoke] ${cmd}`, args);
    if (cmd === "get_screen_size") return { width: 1920, height: 1080 };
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

  let idleTimer = null;
  let sleepTimer = null;
  let surpriseTimer = null;
  let dropTimer = null;
  let wakingTimer = null;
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

  // Start sleep timer at launch (mouse is not near)
  resetSleepTimer();

  sm.onTransition((state, prev) => {
    clearTimeout(idleTimer);
    clearTimeout(surpriseTimer);
    clearTimeout(dropTimer);
    clearTimeout(wakingTimer);
    // NOTE: sleepTimer is NOT cleared here — it runs independently,
    // only cleared/reset by mouse proximity (onMouseNear/onMouseAway)

    switch (state) {
      case STATES.IDLE:
        amoeba.setNoiseParams(8, 1);
        resetIdleTimer();
        break;
      case STATES.WALKING:
        amoeba.setNoiseParams(10, 1.5);
        if (prev === STATES.SURPRISED) {
          const mouse = interaction.getLastMouseScreen();
          mov.fleeFrom(mouse.x, mouse.y);
        } else {
          mov.pickDestination();
        }
        break;
      case STATES.SLEEPING:
        amoeba.setNoiseParams(6, 0.4);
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
        amoeba.setNoiseParams(5, 0.8);
        break;
      case STATES.DROPPED:
        dropStartTime = performance.now();
        dropTimer = setTimeout(() => {
          sm.trigger("dropAnimEnd");
        }, DROP_ANIM_DURATION);
        break;
    }
  });

  // Mouse proximity controls sleep timer
  interaction.onMouseNear = () => {
    clearTimeout(sleepTimer); // mouse is near — don't sleep
  };
  interaction.onMouseAway = () => {
    resetSleepTimer(); // mouse left — restart 30s countdown from any state
  };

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

  // Keyboard shortcut: 's' to force sleep
  window.addEventListener("keydown", (e) => {
    if (e.key === "s") {
      sm.trigger("sleepTimeout");
    }
  });

  function setSvgSize(w, h) {
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
  }

  sm.onTransition(async (state, prev) => {
    if (state === STATES.DRAGGED) {
      setSvgSize(WINDOW_SIZE, DRAG_WINDOW_HEIGHT);
      await invoke("set_window_rect", {
        x: mov.position.x,
        y: mov.position.y - (DRAG_WINDOW_HEIGHT - WINDOW_SIZE),
        width: WINDOW_SIZE,
        height: DRAG_WINDOW_HEIGHT,
      });
    }
    if (state === STATES.DROPPED || state === STATES.IDLE) {
      if (prev === STATES.DROPPED || prev === STATES.DRAGGED) {
        setSvgSize(WINDOW_SIZE, WINDOW_SIZE);
        await invoke("set_window_rect", {
          x: mov.position.x,
          y: mov.position.y,
          width: WINDOW_SIZE,
          height: WINDOW_SIZE,
        });
      }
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
      offsetY = (DRAG_WINDOW_HEIGHT - WINDOW_SIZE);
      scaleX = 0.85;
      scaleY = 1.4;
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
