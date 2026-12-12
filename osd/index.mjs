import { createDisplay } from './display-canvas.mjs';
import { columns, rows, defaults, validateLayout, visibleFields } from './layout.mjs';
import { writeFrame, readout } from './instruments.mjs';
import { defaultFont } from './default-font.mjs';

/** @typedef {import('./index.mjs').OsdTelemetry} OsdTelemetry */

/** The caller owns presentation. This renderer never attaches its canvas. */
export function createOsd(fontSource = defaultFont()) {
  const canvas = document.createElement('canvas');
  const display = createDisplay(canvas, columns, rows, fontSource);
  let layout = defaults();
  let visible = visibleFields(layout, 1);
  let latest;
  let disposed = false;

  function clear() {
    if (latest) display.accept([1]);
    latest = undefined;
  }

  return Object.freeze({
    canvas,
    get revision() { return display.revision; },
    clear,
    setLayout(value) {
      layout = validateLayout(value);
      visible = visibleFields(layout, layout.activeProfile);
      if (latest) writeFrame(display, latest, visible, layout.settings);
    },
    /** @param {OsdTelemetry} telemetry */
    update(telemetry) {
      if (disposed) return;
      const {volts, mode, throttlePct, timeS} = telemetry;
      if (![volts, throttlePct, timeS].every(Number.isFinite) ||
          !['ANGLE', 'ACRO', 'HORIZON'].includes(mode)) return clear();
      latest = {...telemetry};
      writeFrame(display, latest, visible, layout.settings);
      return readout(latest);
    },
    dispose() {
      disposed = true;
      latest = undefined;
      display.dispose();
    }
  });
}
