import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { defaults, storageKey } from '../osd/layout.mjs';

const archive = 'dist/osd.zip';
const entries = execFileSync('unzip',['-Z1',archive],{encoding:'utf8'}).trim().split('\n');
assert.ok(entries.every(name=>name.startsWith('osd/') && !name.includes('..')));
assert.ok(entries.includes('osd/FONT-LICENSE.txt'));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url = new URL(route.request().url());
    const path = url.pathname.slice(1);
    if (url.href === 'https://package.test/') return route.fulfill({contentType:'text/html',
      body:'<script type="module">import surface from "./osd/install.mjs"; window.surface = surface;</script>'});
    if (url.origin !== 'https://package.test' || !entries.includes(path)) {
      errors.push(url.href);
      return route.abort();
    }
    return route.fulfill({contentType:'application/javascript',body:execFileSync('unzip',['-p',archive,path])});
  });
  const layout = defaults();
  layout.activeProfile=2;
  layout.settings.capacity=31;
  layout.settings.timers[1].src=2;
  await page.addInitScript(([key,layout])=>localStorage.setItem(key,JSON.stringify(layout)),
    [storageKey,layout]);
  await page.goto('https://package.test/');
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>window.surface.canvas.isConnected),false);
  await page.evaluate(()=>{
    const hud = {volts:12,throttlePct:25,timeS:90,armed:false,speed:4,altitude:5,roll:-27,pitch:14};
    window.stats={usedMah:31,airtimeS:5,flights:1};
    window.__gsfpv = {status:'ready',controls:{flyingMode:()=> 'angle'},
      session:{runner:{},hud:()=>hud,stats:{life:()=>window.stats}}};
    window.ink = (x,y,w)=>window.surface.canvas.getContext('2d')
      .getImageData(12*x,18*y,12*w,18).data.some(b=>b);
  });
  await page.waitForFunction(()=>window.surface.canvas.isConnected && window.ink(1,2,5)
    && window.ink(23,13,6) && window.ink(11,10,8));
  assert.ok(await page.evaluate(async()=>{
    window.mod = await import('./osd/install.mjs?again');
    return window.mod.default === window.surface && document.querySelectorAll('canvas').length===1;
  }));
  await page.evaluate(()=>{
    window.__gsfpv.session.hud().armed = true;
    window.stats.flights++;
    window.stats.airtimeS=10;
    window.timerPixels=()=>Array.from(window.surface.canvas.getContext('2d').getImageData(23*12,13*18,72,18).data).join();
    window.firstTimer=window.timerPixels();
  });
  // The new interval is again five seconds. Consumed capacity flashes in sync
  // with the warning, without affecting the battery indicator or timer.
  await page.waitForFunction(()=>window.ink(9,11,11) && window.ink(1,2,5));
  await page.waitForFunction(()=>!window.ink(9,11,11) && !window.ink(1,2,5));
  assert.ok(await page.evaluate(()=>window.ink(1,1,6) && window.timerPixels()===window.firstTimer));
  await page.evaluate(()=>{
    window.__gsfpv.session.replay = true;
  });
  await page.waitForFunction(()=>!window.ink(1,2,5) && !window.ink(23,13,6)
    && !window.ink(11,10,8) && window.ink(24,4,5));
  assert.ok(await page.evaluate(()=>{
    const {canvas} = window.surface;
    window.surface.setImmersive(true);
    if (canvas.isConnected) return false;
    window.surface.setImmersive(false);
    if (document.querySelector('canvas')!==canvas) return false;
    window.surface.dispose();
    if (canvas.isConnected || window.dronesBasOsd) return false;
    window.__gsfpv.session.replay = false;
    const next = window.mod.installOsd();
    const ok = next.canvas.isConnected && next.canvas!==canvas;
    next.dispose();
    return ok && !document.querySelector('canvas');
  }));
  assert.deepEqual(errors,[]);
  console.log('Isolated ZIP passed single import, delayed host, duplicate import, armed intervals, blinking warning, replay, immersive switch and reinstall');
} finally {
  await browser.close();
}
