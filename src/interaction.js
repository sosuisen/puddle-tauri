export function createInteraction(svgElement, stateMachine) {
  let isDragging = false;
  let hoverStart = null;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let lastMouseTime = 0;
  let mouseSpeed = 0;
  let onDragMove = null;
  let onMouseNear = null;
  let onMouseAway = null;

  const HOVER_TIME = 1000;
  const FAST_MOUSE_SPEED = 500;

  svgElement.addEventListener("mouseenter", (e) => {
    if (isDragging) return;
    if (stateMachine.state === "sleeping") {
      stateMachine.trigger("wake");
    }
    hoverStart = Date.now();
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    lastMouseTime = Date.now();
    if (onMouseNear) onMouseNear();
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
      if (onMouseAway) onMouseAway();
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
    set onMouseNear(fn) { onMouseNear = fn; },
    set onMouseAway(fn) { onMouseAway = fn; },
    getLastMouseScreen() { return { x: lastMouseX, y: lastMouseY }; },
  };
}
