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

  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  svgElement.appendChild(group);

  // Invisible hit area — same shape as body but with transparent fill for mouse events
  const hitArea = document.createElementNS("http://www.w3.org/2000/svg", "path");
  hitArea.setAttribute("fill", "rgba(0,0,0,0.01)");
  hitArea.setAttribute("stroke", "none");
  hitArea.setAttribute("pointer-events", "fill");
  group.appendChild(hitArea);

  const bodyPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  bodyPath.setAttribute("fill", "none");
  bodyPath.setAttribute("stroke", "#000");
  bodyPath.setAttribute("stroke-width", "2.5");
  bodyPath.setAttribute("stroke-linecap", "round");
  bodyPath.setAttribute("stroke-linejoin", "round");
  bodyPath.setAttribute("pointer-events", "none");
  group.appendChild(bodyPath);

  const leftEye = document.createElementNS("http://www.w3.org/2000/svg", "path");
  leftEye.setAttribute("stroke", "#000");
  leftEye.setAttribute("stroke-width", "2");
  leftEye.setAttribute("stroke-linecap", "round");
  leftEye.setAttribute("fill", "none");
  group.appendChild(leftEye);

  const rightEye = document.createElementNS("http://www.w3.org/2000/svg", "path");
  rightEye.setAttribute("stroke", "#000");
  rightEye.setAttribute("stroke-width", "2");
  rightEye.setAttribute("stroke-linecap", "round");
  rightEye.setAttribute("fill", "none");
  group.appendChild(rightEye);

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

  // Waking eyes (horizontal dashes - -)
  const leftEyeWaking = document.createElementNS("http://www.w3.org/2000/svg", "path");
  leftEyeWaking.setAttribute("stroke", "#000");
  leftEyeWaking.setAttribute("stroke-width", "2");
  leftEyeWaking.setAttribute("stroke-linecap", "round");
  leftEyeWaking.setAttribute("fill", "none");
  leftEyeWaking.setAttribute("visibility", "hidden");
  group.appendChild(leftEyeWaking);

  const rightEyeWaking = document.createElementNS("http://www.w3.org/2000/svg", "path");
  rightEyeWaking.setAttribute("stroke", "#000");
  rightEyeWaking.setAttribute("stroke-width", "2");
  rightEyeWaking.setAttribute("stroke-linecap", "round");
  rightEyeWaking.setAttribute("fill", "none");
  rightEyeWaking.setAttribute("visibility", "hidden");
  group.appendChild(rightEyeWaking);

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

  // Surprised eyes (× marks)
  const leftEyeX = document.createElementNS("http://www.w3.org/2000/svg", "path");
  leftEyeX.setAttribute("stroke", "#000");
  leftEyeX.setAttribute("stroke-width", "2");
  leftEyeX.setAttribute("stroke-linecap", "round");
  leftEyeX.setAttribute("fill", "none");
  leftEyeX.setAttribute("visibility", "hidden");
  group.appendChild(leftEyeX);

  const rightEyeX = document.createElementNS("http://www.w3.org/2000/svg", "path");
  rightEyeX.setAttribute("stroke", "#000");
  rightEyeX.setAttribute("stroke-width", "2");
  rightEyeX.setAttribute("stroke-linecap", "round");
  rightEyeX.setAttribute("fill", "none");
  rightEyeX.setAttribute("visibility", "hidden");
  group.appendChild(rightEyeX);

  const zzzGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
  zzzGroup.setAttribute("fill", "#000");
  zzzGroup.setAttribute("font-family", "'Comic Sans MS', 'Comic Sans', cursive");
  zzzGroup.setAttribute("visibility", "hidden");
  const z1 = document.createElementNS("http://www.w3.org/2000/svg", "text");
  z1.setAttribute("font-size", "10");
  z1.textContent = "z";
  const z2 = document.createElementNS("http://www.w3.org/2000/svg", "text");
  z2.setAttribute("font-size", "13");
  z2.textContent = "z";
  const z3 = document.createElementNS("http://www.w3.org/2000/svg", "text");
  z3.setAttribute("font-size", "16");
  z3.textContent = "z";
  zzzGroup.appendChild(z1);
  zzzGroup.appendChild(z2);
  zzzGroup.appendChild(z3);
  group.appendChild(zzzGroup);

  // Sleeping mouth (open 'o' shape)
  const sleepMouth = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
  sleepMouth.setAttribute("fill", "none");
  sleepMouth.setAttribute("stroke", "#000");
  sleepMouth.setAttribute("stroke-width", "1.5");
  sleepMouth.setAttribute("visibility", "hidden");
  group.appendChild(sleepMouth);

  function getControlPoints(centerX, centerY, radiusX, radiusY) {
    const points = [];
    for (let i = 0; i < NUM_POINTS; i++) {
      const angle = (i / NUM_POINTS) * Math.PI * 2;
      const n = noise(
        Math.cos(angle) + time * 0.01 * noiseSpeed,
        Math.sin(angle) + time * 0.01 * noiseSpeed
      );
      points.push({
        x: centerX + Math.cos(angle) * (radiusX + n * noiseAmplitude),
        y: centerY + Math.sin(angle) * (radiusY + n * noiseAmplitude),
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

  function setEyeState(state) {
    const isNormal = state === "idle" || state === "walking" || state === "dropped";
    const isDragged = state === "dragged";
    const isSurprised = state === "surprised";
    const isSleeping = state === "sleeping";
    const isWaking = state === "waking";
    const isHappy = state === "happy";

    leftEye.setAttribute("visibility", isNormal ? "visible" : "hidden");
    rightEye.setAttribute("visibility", isNormal ? "visible" : "hidden");

    leftEyeX.setAttribute("visibility", "hidden");
    rightEyeX.setAttribute("visibility", "hidden");

    leftEyeClosed.setAttribute("visibility", isSleeping ? "visible" : "hidden");
    rightEyeClosed.setAttribute("visibility", isSleeping ? "visible" : "hidden");

    leftEyeWaking.setAttribute("visibility", isWaking ? "visible" : "hidden");
    rightEyeWaking.setAttribute("visibility", isWaking ? "visible" : "hidden");

    leftEyeHappy.setAttribute("visibility", isHappy ? "visible" : "hidden");
    rightEyeHappy.setAttribute("visibility", isHappy ? "visible" : "hidden");
  }

  function render(state, offsetY = 0, scaleX = 1, scaleY = 1, dirX = 0, dirY = 0, wakingProgress = 0) {
    time++;
    const cx = CENTER_X;
    const cy = CENTER_Y + offsetY;
    const rx = BASE_RADIUS * scaleX;
    const ry = BASE_RADIUS * scaleY;

    const points = getControlPoints(cx, cy, rx, ry);
    const pathD = pointsToPath(points);
    hitArea.setAttribute("d", pathD);
    bodyPath.setAttribute("d", pathD);

    const eyeOffsetX = 10;
    const eyeOffsetY = -5;
    const eyeHeight = 6;
    const gazeShift = 7;
    const lx = cx - eyeOffsetX + dirX * gazeShift;
    const rx2 = cx + eyeOffsetX + dirX * gazeShift;
    const ey = cy + eyeOffsetY + dirY * gazeShift;
    const isSurprised = state === "surprised";
    const h = isSurprised ? eyeHeight * 1.6 : eyeHeight;

    leftEye.setAttribute("d", `M ${lx} ${ey - h / 2} L ${lx} ${ey + h / 2}`);
    rightEye.setAttribute("d", `M ${rx2} ${ey - h / 2} L ${rx2} ${ey + h / 2}`);

    // ~ eyes for surprised
    const sw = 5;
    leftEyeX.setAttribute("d", `M ${lx - sw} ${ey} Q ${lx - sw/2} ${ey - 3} ${lx} ${ey} Q ${lx + sw/2} ${ey + 3} ${lx + sw} ${ey}`);
    rightEyeX.setAttribute("d", `M ${rx2 - sw} ${ey} Q ${rx2 - sw/2} ${ey - 3} ${rx2} ${ey} Q ${rx2 + sw/2} ${ey + 3} ${rx2 + sw} ${ey}`);

    // Sleeping eyes: breathing affects curve depth and position
    const sleepBreath = Math.sin(time * 0.04) * 0.5 + 0.5; // 0~1, synced with mouth/body
    const curveDepth = 3 + sleepBreath * 3; // 3~6 arc depth
    const eyeBob = (1 - sleepBreath) * 1.5; // eyes rise when mouth opens
    const sey = ey + eyeBob;
    leftEyeClosed.setAttribute("d", `M ${lx - 4} ${sey} Q ${lx} ${sey + curveDepth} ${lx + 4} ${sey}`);
    rightEyeClosed.setAttribute("d", `M ${rx2 - 4} ${sey} Q ${rx2} ${sey + curveDepth} ${rx2 + 4} ${sey}`);

    // Waking eyes: horizontal dashes
    leftEyeWaking.setAttribute("d", `M ${lx - 4} ${ey} L ${lx + 4} ${ey}`);
    rightEyeWaking.setAttribute("d", `M ${rx2 - 4} ${ey} L ${rx2 + 4} ${ey}`);

    leftEyeHappy.setAttribute("d", `M ${lx - 4} ${ey} Q ${lx} ${ey - 5} ${lx + 4} ${ey}`);
    rightEyeHappy.setAttribute("d", `M ${rx2 - 4} ${ey} Q ${rx2} ${ey - 5} ${rx2 + 4} ${ey}`);

    setEyeState(state);

    zzzGroup.setAttribute("visibility", state === "sleeping" ? "visible" : "hidden");
    if (state === "sleeping") {
      const baseX = cx + 18;
      const baseY = cy - 20;
      const bob1 = Math.sin(time * 0.05) * 2;
      const bob2 = Math.sin(time * 0.05 + 1) * 2;
      const bob3 = Math.sin(time * 0.05 + 2) * 2;
      z1.setAttribute("x", baseX);
      z1.setAttribute("y", baseY + bob1);
      z2.setAttribute("x", baseX + 8);
      z2.setAttribute("y", baseY - 8 + bob2);
      z3.setAttribute("x", baseX + 17);
      z3.setAttribute("y", baseY - 18 + bob3);
    }

    // Mouth
    // wakingProgress 0~1: mouth shows in the final pause phase (progress > bodyRatio)
    // bodyRatio is ~0.63 (1200/1900), but we use >= 0.63 as threshold
    const showMouth = state === "sleeping" || (state === "waking" && wakingProgress >= 0.63);
    sleepMouth.setAttribute("visibility", showMouth ? "visible" : "hidden");
    if (state === "sleeping") {
      const mouthBreath = Math.sin(time * 0.04) * 0.5 + 0.5; // 0~1
      sleepMouth.setAttribute("cx", cx);
      sleepMouth.setAttribute("cy", ey + 12);
      sleepMouth.setAttribute("rx", 1.5 + mouthBreath * 1);
      sleepMouth.setAttribute("ry", 1.5 + mouthBreath * 2);
    } else if (state === "waking") {
      sleepMouth.setAttribute("cx", cx);
      sleepMouth.setAttribute("cy", ey + 12);
      sleepMouth.setAttribute("rx", 3);
      sleepMouth.setAttribute("ry", 4);
    } else if (state === "surprised") {
      sleepMouth.setAttribute("cx", cx);
      sleepMouth.setAttribute("cy", ey + 20);
      sleepMouth.setAttribute("rx", 4);
      sleepMouth.setAttribute("ry", 5);
    }
  }

  function setNoiseParams(amplitude, speed) {
    noiseAmplitude = amplitude;
    noiseSpeed = speed;
  }

  function setColor(color) {
    bodyPath.setAttribute("stroke", color);
    leftEye.setAttribute("stroke", color);
    rightEye.setAttribute("stroke", color);
    leftEyeClosed.setAttribute("stroke", color);
    rightEyeClosed.setAttribute("stroke", color);
    leftEyeWaking.setAttribute("stroke", color);
    rightEyeWaking.setAttribute("stroke", color);
    leftEyeHappy.setAttribute("stroke", color);
    rightEyeHappy.setAttribute("stroke", color);
    leftEyeX.setAttribute("stroke", color);
    rightEyeX.setAttribute("stroke", color);
    sleepMouth.setAttribute("stroke", color);
    zzzGroup.setAttribute("fill", color);
  }

  return { render, setNoiseParams, setColor, group, get time() { return time; } };
}
