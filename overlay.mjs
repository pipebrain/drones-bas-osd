import { Display } from './display.mjs';

function makeAtlas(source) {
  const [header, ...bytes] = source.trim().split(/\r?\n/);
  if (header !== 'MAX7456' || bytes.length !== 256 * 64) throw new Error('Invalid OSD font');
  const atlas = document.createElement('canvas');
  atlas.width = 16 * 12;
  atlas.height = 16 * 18;
  const ctx = atlas.getContext('2d');
  const pixels = ctx.createImageData(atlas.width, atlas.height);
  for (let glyph = 0; glyph < 256; glyph++) {
    for (let p = 0; p < 216; p++) {
      const value = parseInt(bytes[glyph * 64 + (p >> 2)], 2);
      const color = (value >> (6 - 2 * (p % 4))) & 3;
      if (color & 1) continue;
      const x = (glyph % 16) * 12 + p % 12;
      const y = (glyph >> 4) * 18 + Math.floor(p / 12);
      const offset = (y * atlas.width + x) * 4;
      pixels.data.fill(color === 2 ? 255 : 0, offset, offset + 3);
      pixels.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return atlas;
}

export async function createOverlay(canvas, columns = 30, rows = 16, fontSource) {
  const display = new Display(columns, rows);
  if (fontSource === undefined) {
    const response = await fetch(new URL('./assets/default.mcm', import.meta.url));
    if (!response.ok) throw new Error('Unable to load the OSD font');
    fontSource = await response.text();
  }
  const atlas = makeAtlas(fontSource);
  const ctx = canvas.getContext('2d');
  canvas.width = columns * 12;
  canvas.height = rows * 18;
  let timer;
  let showBlink = true;
  let disposed = false;

  function paint() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < display.visible.length; i++) {
      const value = display.visible[i];
      if (value === 32 || (!showBlink && value & 256)) continue;
      const glyph = value & 255;
      ctx.drawImage(atlas, (glyph % 16) * 12, (glyph >> 4) * 18, 12, 18,
        (i % columns) * 12, Math.floor(i / columns) * 18, 12, 18);
    }
  }

  return {
    accept(payload) {
      if (disposed || !display.apply(payload)) return;
      const blinking = display.visible.some(cell => cell & 256);
      if (blinking && timer === undefined) {
        timer = setInterval(() => { showBlink = !showBlink; paint(); }, 500);
      } else if (!blinking) {
        clearInterval(timer);
        timer = undefined;
        showBlink = true;
      }
      paint();
    },
    dispose() {
      disposed = true;
      clearInterval(timer);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };
}
