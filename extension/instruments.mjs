import { mountFlightOsd } from '../osd/flight.mjs';
import font from '../assets/default.mcm';

if (!window.dronesBasOsd) {
  const surface = mountFlightOsd(font);
  window.dronesBasOsd = surface;
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    surface.dispose();
    delete window.dronesBasOsd;
  });
}
