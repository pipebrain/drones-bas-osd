// The live host, extension and portable package share this entry.
import { mountFlightOsd } from './flight.mjs';
export { attachOsdQuad } from './playcanvas.mjs';

export function installOsd() {
  if (window.dronesBasOsd) return window.dronesBasOsd;
  const surface = mountFlightOsd();
  const installed = Object.freeze({
    canvas: surface.canvas,
    get revision() { return surface.revision; },
    setImmersive: surface.setImmersive,
    dispose() {
      window.removeEventListener('pagehide', onHide);
      if (window.dronesBasOsd === installed) delete window.dronesBasOsd;
      surface.dispose();
    }
  });
  function onHide(event) {
    if (!event.persisted) installed.dispose();
  }
  window.dronesBasOsd = installed;
  window.addEventListener('pagehide', onHide);
  return installed;
}

export default installOsd();
