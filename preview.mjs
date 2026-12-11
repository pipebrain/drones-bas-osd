import { createOverlay } from './overlay.mjs';

const canvas = document.querySelector('canvas');
const overlay = await createOverlay(canvas);
const start = performance.now();
const ascii = new TextEncoder();
function write(row, col, glyphs) {
  overlay.accept([3, row, col, 0, ...glyphs]);
}
function draw() {
  const elapsed = Math.floor((performance.now() - start) / 1000);
  const time = Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0');
  overlay.accept([2]);
  write(1, 1, [0x90, ...ascii.encode('16.4'), 0x06]);
  write(1, 24, ascii.encode('ANGLE'));
  write(14, 1, [0x04, ...ascii.encode(' 32%')]);
  write(14, Math.max(0, 29 - time.length - 1), [0x9b, ...ascii.encode(time)]);
  overlay.accept([4]);
}
draw();
const timer = setInterval(draw, 1000);
window.addEventListener('pagehide', event => {
  if (!event.persisted) { clearInterval(timer); overlay.dispose(); }
});
