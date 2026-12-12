import { Display } from './display.mjs';

import { decodeFont, packFont } from './fonts.mjs';

export function createDisplay(canvas, columns, rows, fontSource) {
  const hostFont = fontSource===undefined ? 'default' : packFont(fontSource);
  const palette = [0, new Uint32Array(Uint8Array.of(0,0,0,255).buffer)[0], 0xffffffff];
  const ctx = canvas.getContext('2d', {alpha:true});
  let display, image, pixels, font, current;
  let timer;
  let showBlink = true;
  let disposed = false;
  let revision = 0;

  function configure(cols,lines,id='default') {
    const key=id==='default'?hostFont:id;
    if (key===current && cols===columns && lines===rows) return;
    if (key!==current) font=decodeFont(key);
    current=key;
    columns=cols;
    rows=lines;
    clearInterval(timer);
    timer=undefined;
    showBlink=true;
    display=new Display(columns,rows);
    canvas.width=columns*font.width;
    canvas.height=rows*font.height;
    image=ctx.createImageData(canvas.width,canvas.height);
    pixels=new Uint32Array(image.data.buffer);
    revision++;
  }
  configure(columns,rows);

  function paint() {
    pixels.fill(0);
    for (let i = 0; i < display.visible.length; i++) {
      const value = display.visible[i];
      if (value === 32 || (!showBlink && value & 256)) continue;
      const tile=font.tiles[value&255];
      const {width,height}=font;
      let dst=Math.floor(i/columns)*height*canvas.width+(i%columns)*width;
      for (let y=0;y<height;y++,dst+=canvas.width) {
        for (let x=0;x<width;x++) pixels[dst+x]=palette[tile.colors[y*tile.w+x]];
      }
    }
    ctx.putImageData(image, 0, 0);
    revision++;
  }

  return {
    configure,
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
