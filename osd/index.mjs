import { createDisplay } from './display-canvas.mjs';
import { drawInstruments } from './instruments.mjs';

/** @typedef {import('./index.mjs').OsdTelemetry} OsdTelemetry */

/** The caller owns presentation. This renderer never attaches its canvas. */
export function createOsd(fontSource) {
  const canvas = document.createElement('canvas');
  const display = createDisplay(canvas, 30, 16, fontSource);
  let lastKey;
  let readout;
  let disposed = false;

  function clear() {
    if (lastKey !== undefined) display.accept([1]);
    lastKey = readout = undefined;
  }

  return Object.freeze({
    canvas,
    get revision() { return display.revision; },
    clear,
    /** @param {OsdTelemetry} telemetry */
    update({ volts, mode, throttlePct, timeS }) {
      if (disposed) return;
      if (![volts, throttlePct, timeS].every(Number.isFinite) ||
          !['ANGLE', 'ACRO', 'HORIZON'].includes(mode)) return clear();
      const key = [volts.toFixed(1), mode, Math.round(throttlePct), Math.floor(timeS)].join('/');
      if (key !== lastKey) {
        readout = drawInstruments(display, { volts, mode, throttlePct, timeS });
        lastKey = key;
      }
      return readout;
    },
    dispose() {
      disposed = true;
      display.dispose();
    }
  });
}
