import { createOverlay } from './overlay.mjs';
import { drawInstruments } from './instruments.mjs';

const overlay = await createOverlay(document.querySelector('canvas'));
const start = performance.now();
function draw() {
  drawInstruments(overlay, {volts: 16.4, mode: 'ANGLE', throttlePct: 32,
    timeS: (performance.now() - start) / 1000});
}
draw();
const timer = setInterval(draw, 1000);
window.addEventListener('pagehide', event => {
  if (!event.persisted) { clearInterval(timer); overlay.dispose(); }
});
