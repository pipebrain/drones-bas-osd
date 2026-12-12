import { createDisplay } from './display-canvas.mjs';
import { grid, defaults, validateLayout, visibleFields } from './layout.mjs';
import { writeFrame, readout } from './instruments.mjs';

/** @typedef {import('./index.mjs').OsdTelemetry} OsdTelemetry */

/** The caller owns presentation. This renderer never attaches its canvas. */
export function createOsd(fontSource) {
  const canvas = document.createElement('canvas');
  let layout = defaults();
  const {columns,rows}=grid(layout.format);
  const display = createDisplay(canvas, columns, rows, fontSource);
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
      if (disposed) return;
      layout = validateLayout(value);
      const {columns,rows}=grid(layout.format);
      display.configure(columns,rows,layout.font);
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
