import { createOverlay } from '../overlay.mjs';
import { drawInstruments } from '../instruments.mjs';
import font from '../assets/default.mcm';

const canvas = document.createElement('canvas');
canvas.id = 'drones-bas-osd';
canvas.inert = true;
canvas.setAttribute('aria-hidden', 'true');
Object.assign(canvas.style, {
  position: 'fixed', inset: '0', width: '100%', height: '100%',
  pointerEvents: 'none', userSelect: 'none', imageRendering: 'pixelated',
  zIndex: '2147483647', background: 'transparent'
});

async function mount() {
  const overlay = await createOverlay(canvas, 30, 16, font);
  let previous;
  function sample() {
    const host = window.__gsfpv;
    const session = host?.session;
    const mode = host?.controls?.flyingMode?.();
    const hud = host?.status === 'ready' && session?.runner ? session.hud() : null;
    if (!hud || ![hud.volts, hud.timeS, hud.throttlePct].every(Number.isFinite) ||
        !['acro', 'angle', 'horizon'].includes(mode)) {
      canvas.remove();
      previous = undefined;
      return;
    }
    const parent = document.fullscreenElement ?? document.body;
    if (canvas.parentElement !== parent) parent.append(canvas);
    const key = [hud.volts.toFixed(1), hud.throttlePct, Math.floor(hud.timeS), mode].join('/');
    if (previous === key) return;
    previous = key;
    canvas.dataset.readout = drawInstruments(overlay, { ...hud, mode: mode.toUpperCase() });
  }
  sample();
  const interval = setInterval(sample, 100);
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    clearInterval(interval);
    overlay.dispose();
    canvas.remove();
  });
}
void mount();
