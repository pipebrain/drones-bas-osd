import { createOverlay } from './overlay.mjs';
import { drawInstruments } from './instruments.mjs';

import { grid, loadLayout, storageKey } from './osd/layout.mjs';

const overlay = await createOverlay(document.querySelector('canvas'));
let {layout} = loadLayout();
let timer;
function refresh() {
  clearInterval(timer);
  draw();
  const delay=layout.settings.timers.some(t=>t.precision===1)?16:100;
  timer=setInterval(draw,delay);
}
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) { layout = loadLayout().layout; refresh(); }
});
const start = performance.now();
function draw() {
  const {columns,rows}=grid(layout.format);
  overlay.configure(columns,rows,layout.font);
  drawInstruments(overlay, {volts: 16.4, mode: 'ANGLE', throttlePct: 32,
    lastArmedTimeS:(performance.now()-start)/1000, timeS: (performance.now() - start) / 1000, armed:true, altitudeM:23.4, speedMps:12,
    pitchDeg:4.2, rollDeg:-13.6, usedMah:127, armedTimeS:(performance.now()-start)/1000}, layout);
}
refresh();
window.addEventListener('pagehide', event => {
  if (!event.persisted) { clearInterval(timer); overlay.dispose(); }
});
