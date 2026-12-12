import { createDisplay } from './display-canvas.mjs';
import { columns, rows, defaults, validateLayout } from './layout.mjs';
import { drawInstruments } from './instruments.mjs';

/** @typedef {import('./index.mjs').OsdTelemetry} OsdTelemetry */

/** The caller owns presentation. This renderer never attaches its canvas. */
export function createOsd(fontSource) {
  const canvas = document.createElement('canvas');
  const display = createDisplay(canvas, columns, rows, fontSource);
  let layout = defaults();
  let latest;
  let lastKey;
  let readout;
  let disposed = false;

  function clear() {
    if (lastKey !== undefined) display.accept([1]);
    lastKey = readout = latest = undefined;
  }

  const surface = Object.freeze({
    canvas,
    get revision() { return display.revision; },
    clear,
    setLayout(value) {
      layout = validateLayout(value);
      if (latest) {
        lastKey = undefined;
        surface.update(latest);
      }
    },
    /** @param {OsdTelemetry} telemetry */
    update({ volts, mode, throttlePct, timeS }) {
      if (disposed) return;
      if (![volts, throttlePct, timeS].every(Number.isFinite) ||
          !['ANGLE', 'ACRO', 'HORIZON'].includes(mode)) return clear();
      const key = [volts.toFixed(volts < 10 ? 2 : 1), mode, Math.round(throttlePct), Math.floor(timeS)].join('/');
      if (key !== lastKey) {
        latest = { volts, mode, throttlePct, timeS };
        readout = drawInstruments(display, latest, layout);
        lastKey = key;
      }
      return readout;
    },
    dispose() {
      disposed = true;
      display.dispose();
    }
  });
  return surface;
}
