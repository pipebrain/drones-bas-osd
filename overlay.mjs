import { createDisplay } from './osd/display-canvas.mjs';

export async function createOverlay(canvas, columns = 30, rows = 16, fontSource) {
  if (fontSource === undefined) {
    const response = await fetch(new URL('./assets/default.mcm', import.meta.url));
    if (!response.ok) throw new Error('Unable to load the OSD font');
    fontSource = await response.text();
  }
  return createDisplay(canvas, columns, rows, fontSource);
}
