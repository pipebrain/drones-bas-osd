import { Display } from './display.mjs';

// MAX7456 uses 54 bytes per 12x18 character, padded to 64. Store RGBA
// words in CPU memory so the output surface is the only canvas we own.
function decodeFont(source) {
  const [header, ...bytes] = source.trim().split(/\r?\n/);
  if (header !== 'MAX7456' || bytes.length !== 256 * 64 ||
      !bytes.every(byte => /^[01]{8}$/.test(byte))) throw new Error('Invalid OSD font');
  const black = new Uint32Array(Uint8Array.of(0, 0, 0, 255).buffer)[0];
  const glyphs = new Uint32Array(256 * 216);
  for (let glyph = 0; glyph < 256; glyph++) {
    for (let p = 0; p < 216; p++) {
      const value = parseInt(bytes[glyph * 64 + (p >> 2)], 2);
      const color = (value >> (6 - 2 * (p % 4))) & 3;
      glyphs[glyph * 216 + p] = color & 1 ? 0 : color === 2 ? 0xffffffff : black;
    }
  }
  return glyphs;
}

export function createDisplay(canvas, columns, rows, fontSource) {
  const display = new Display(columns, rows);
  const glyphs = decodeFont(fontSource);
  canvas.width = columns * 12;
  canvas.height = rows * 18;
  const ctx = canvas.getContext('2d', {alpha: true});
  const image = ctx.createImageData(canvas.width, canvas.height);
  const pixels = new Uint32Array(image.data.buffer);
  let timer;
  let showBlink = true;
  let disposed = false;
  let revision = 0;

  function paint() {
    pixels.fill(0);
    for (let i = 0; i < display.visible.length; i++) {
      const value = display.visible[i];
      if (value === 32 || (!showBlink && value & 256)) continue;
      let src = (value & 255) * 216;
      let dst = Math.floor(i / columns) * 18 * canvas.width + (i % columns) * 12;
      for (let y = 0; y < 18; y++, dst += canvas.width) {
        for (let x = 0; x < 12; x++) pixels[dst + x] = glyphs[src++];
      }
    }
    ctx.putImageData(image, 0, 0);
    revision++;
  }

  return {
    get revision() { return revision; },
    accept(payload) {
      if (disposed) return;
      // Compare the composed rows, so hidden telemetry and sub-digit changes
      // never repaint or upload an identical texture.
      if (payload[0] === 4 && display.pending.every((cell,i) => cell === display.visible[i])) return;
      if (!display.apply(payload)) return;
      const blinking = display.visible.some(cell => cell & 256);
      if (blinking && timer === undefined) {
        timer = setInterval(() => { showBlink = !showBlink; paint(); }, 250);
      } else if (!blinking) {
        clearInterval(timer);
        timer = undefined;
        showBlink = true;
      }
      paint();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearInterval(timer);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      revision++;
    }
  };
}
