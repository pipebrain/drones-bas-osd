import { createOverlay } from './overlay.mjs';
import { drawInstruments } from './instruments.mjs';

import { loadLayout, storageKey } from './osd/layout.mjs';

const overlay = await createOverlay(document.querySelector('canvas'));
let {layout} = loadLayout();
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) { layout = loadLayout().layout; draw(); }
});
const start = performance.now();
function draw() {
  drawInstruments(overlay, {volts: 16.4, mode: 'ANGLE', throttlePct: 32,
    timeS: (performance.now() - start) / 1000, armed:true, altitudeM:23.4, speedMps:12,
    pitchDeg:4.2, rollDeg:-13.6, usedMah:127, armedTimeS:(performance.now()-start)/1000}, layout);
}
draw();
const timer = setInterval(draw, 1000);
window.addEventListener('pagehide', event => {
  if (!event.persisted) { clearInterval(timer); overlay.dispose(); }
});
