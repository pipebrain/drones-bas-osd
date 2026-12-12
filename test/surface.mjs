import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { defaults, switchFormat, storageKey } from '../osd/layout.mjs';
import { build } from 'esbuild';

const adapter = await build({entryPoints: ['osd/playcanvas.mjs'], bundle: true,
  globalName: 'adapter', format: 'iife', write: false});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader']
});
async function verify(format,font,width,height) {
  const layout=switchFormat(defaults(),format);
  layout.font=font;
  const page = await browser.newPage();
  page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text()); });
  await page.route('https://surface.test/',r=>r.fulfill({contentType:'text/html',
    body:`<canvas id="view" width="${width}" height="${height}"></canvas>`}));
  await page.goto('https://surface.test/');
  await page.evaluate(([key,layout])=>localStorage.setItem(key,JSON.stringify(layout)),[storageKey,layout]);
  await page.addScriptTag({path: 'node_modules/playcanvas/build/playcanvas.js'});
  await page.addScriptTag({content: adapter.outputFiles[0].text});
  await page.evaluate(() => {
    window.data = {volts: 12.6, throttlePct: 5, timeS: 4};
    window.__gsfpv = {
      status: 'ready', controls: {flyingMode: () => 'angle'},
      session: {runner: {}, hud: () => window.data}
    };
    window.created = [];
    const create = document.createElement.bind(document);
    document.createElement = function(tag, ...args) {
      if (tag !== 'script') window.created.push(tag);
      return create(tag, ...args);
    };
  });
  await page.addScriptTag({path: 'dist/drones-bas-osd/instruments.js'});
  assert.deepEqual(await page.evaluate(() => window.created), ['canvas']);
  const result = await page.evaluate(async () => {
    const s = window.dronesBasOsd;
    const source = document.querySelector('#drones-bas-osd');
    const { width, height } = source;
    const app = new pc.Application(document.querySelector('#view'), {
      graphicsDeviceOptions: { antialias: false, preserveDrawingBuffer: true }
    });
    const camera = new pc.Entity('Head', app);
    camera.addComponent('camera', {projection: pc.PROJECTION_ORTHOGRAPHIC,
      orthoHeight: 0.5, clearColor: new pc.Color(0, 1, 0)});
    app.root.addChild(camera);
    app.start();
    const link = adapter.attachOsdQuad(pc, app, camera, s, {width: width/height, height: 1});
    let uploads = 0;
    const upload = link.texture.upload.bind(link.texture);
    link.texture.upload = () => { uploads++; upload(); };
    const wait = () => new Promise(resolve => setTimeout(resolve, 250));
    function compare() {
      // Read the final rendered frame. Transparent pixels must leave the scene green.
      app.render();
      const gl = app.graphicsDevice.gl;
      const raw = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
      const src = source.getContext('2d').getImageData(0, 0, width, height).data;
      let different = 0, ink = 0;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = 4 * (y * width + x), j = 4 * ((height-1 - y) * width + x);
        const opaque = src[i+3] === 255;
        if (opaque) ink++;
        const rgb = opaque ? src[i] : 0;
        if (raw[j] !== rgb || raw[j+1] !== (opaque ? rgb : 255) || raw[j+2] !== rgb) different++;
      }
      return {different, ink};
    }
    await wait();
    const first = compare();
    const steady = uploads;
    const detached = source === link.texture.getSource() && !source.isConnected;
    camera.setPosition(2, 4, 1);
    camera.setEulerAngles(40, 20, 10);
    window.data.timeS = 19;
    window.data.throttlePct = 84;
    await wait();
    const moved = compare();
    const updated = uploads;
    window.__gsfpv.status = 'loading';
    await wait();
    const blank = compare();
    window.__gsfpv.status = 'ready';
    await wait();
    link.dispose();
    const restored = source === document.querySelector('#drones-bas-osd') && source.isConnected;
    app.destroy();
    return {width, height, first, moved, blank, detached, restored, steady, updated};
  });
  await page.close();
  console.log(format,font,result);
  assert.equal(result.width,width);
  assert.equal(result.height,height);
  assert.ok(result.detached && result.restored);
  assert.ok(result.first.ink && result.moved.ink && result.first.ink !== result.moved.ink);
  assert.equal(result.first.different + result.moved.different + result.blank.different, 0);
  assert.equal(result.blank.ink, 0);
  assert.equal(result.steady, 0);
  assert.equal(result.updated, 1);
}
try {
  await verify('PAL','default',360,288);
  await verify('NTSC','vision',360,234);
  await verify('HD','bold',636,360);
  await verify('HD','FBsmallone',424,240);
} finally {
  await browser.close();
}
