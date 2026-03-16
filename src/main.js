import { createAmoeba } from "./amoeba.js";

const svg = document.getElementById("mascot-svg");
const amoeba = createAmoeba(svg);

function loop() {
  amoeba.render("idle");
  requestAnimationFrame(loop);
}
loop();
