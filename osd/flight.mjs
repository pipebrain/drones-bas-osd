import { createOsd } from './index.mjs';

// The only module that knows about the upstream simulator or desktop layout.
export function mountFlightOsd(fontSource) {
  const osd = createOsd(fontSource);
  const { canvas } = osd;
  canvas.id = 'drones-bas-osd';
  canvas.inert = true;
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed', inset: '0', width: '100%', height: '100%',
    pointerEvents: 'none', userSelect: 'none', imageRendering: 'pixelated',
    zIndex: '2147483647', background: 'transparent'
  });

  let immersive = false;
  let disposed = false;
  function present() {
    if (disposed || immersive || !canvas.dataset.readout) {
      if (canvas.parentNode) canvas.remove();
      return;
    }
    const parent = document.fullscreenElement ?? document.body;
    if (parent && canvas.parentElement !== parent) parent.append(canvas);
  }

  function sample() {
    const host = window.__gsfpv;
    const session = host?.session;
    const hud = host?.status === 'ready' && session?.runner ? session.hud() : null;
    let text;
    if (hud) {
      text = osd.update({
        volts: hud.volts,
        mode: host.controls?.flyingMode?.()?.toUpperCase(),
        throttlePct: hud.throttlePct,
        timeS: hud.timeS
      });
    } else osd.clear();
    if (text !== canvas.dataset.readout) {
      if (text) canvas.dataset.readout = text;
      else delete canvas.dataset.readout;
    }
    present();
  }

  sample();
  const interval = setInterval(sample, 100);
  document.addEventListener('fullscreenchange', present);
  return Object.freeze({
    canvas,
    get revision() { return osd.revision; },
    setImmersive(active) {
      immersive = active;
      present();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearInterval(interval);
      document.removeEventListener('fullscreenchange', present);
      canvas.remove();
      osd.dispose();
    }
  });
}
