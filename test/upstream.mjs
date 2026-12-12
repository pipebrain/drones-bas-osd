import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const extension = resolve('dist/drones-bas-osd');
const launch = process.env.FLIGHT_URL;
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium', executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: true, viewport: { width: 1120, height: 760 },
  args: launch ? ['--disable-extensions','--enable-unsafe-swiftshader'] : ['--disable-extensions-except=' + extension, '--load-extension=' + extension]
});
const page = await context.newPage();
// Stock flight can open its software-rendering notice above the pause menu.
// Acknowledge it normally, leaving the simulator's warning preferences intact.
await page.addLocatorHandler(page.locator('[data-action="gpu-hint-ok"]'), button => button.click());
if (process.env.CI) page.setDefaultTimeout(90000);

const readout = page.locator('#drones-bas-osd');
try {
  await page.goto(launch || 'https://gsfpv.flyreelstudio.eu/en/fly/?scene=39e63ce9&nowarn=1&set.input.howToFly=false', {waitUntil: 'domcontentloaded'});
  const keyboard = page.locator('[data-action=radio-keyboard]');
  await keyboard.waitFor({ timeout: 120000 });
  await keyboard.click();
  await readout.waitFor({timeout: 60000});
  const verify = () => page.waitForFunction(() => {
    const host = window.__gsfpv;
    const hud = host.session.hud();
    const seconds = Math.floor(hud.timeS);
    const clock = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    const values = [hud.volts.toFixed(1) + ' V', host.controls.flyingMode().toUpperCase(), hud.throttlePct + '%', clock];
    return values.join(' · ') === document.querySelector('#drones-bas-osd')?.dataset.readout;
  });
  await verify();
  const before = await readout.getAttribute('data-readout');
  const image = await readout.evaluate(c => c.toDataURL());
  await page.waitForFunction(image => document.querySelector('#drones-bas-osd').toDataURL() !== image, image);
  assert.equal(await readout.evaluate(c => c.inert && getComputedStyle(c).pointerEvents === 'none'), true);
  await page.evaluate(() => {
    const surface = window.dronesBasOsd;
    if (surface.canvas !== document.querySelector('#drones-bas-osd')) throw new Error('Unexpected surface');
    window.savedCanvas = surface.canvas;
    window.savedRevision = surface.revision;
    surface.setImmersive(true);
  });
  await page.waitForFunction(() => !window.savedCanvas.isConnected &&
    window.dronesBasOsd.revision > window.savedRevision);
  await page.evaluate(() => window.dronesBasOsd.setImmersive(false));
  assert.ok(await readout.evaluate(c => c === window.savedCanvas));
  await verify();
  const pause = page.locator('button[data-action=pause]');
  assert.ok(await pause.evaluate(b => {
    const r = b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }));
  await pause.click();
  await page.waitForFunction(() => window.__gsfpv.session.paused);
  // Let the menu settle and acknowledge any software rendering note before resuming.
  await page.locator('[data-action="pause.continue"]').click({trial:true});
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__gsfpv.session.paused);
  // The first key starts the motors. On slow software renderers that transition
  // can consume the initial press. Wait for it before testing held climb input.
  if (!await page.evaluate(() => window.__gsfpv.session.hud().armed)) {
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__gsfpv.session.hud().armed);
  }
  console.log('Resumed and armed, checking live throttle');
  const deadline = Date.now() + 60000;
  let throttle = 0;
  try {
    do {
      await page.keyboard.down('Space');
      await page.waitForTimeout(250);
      throttle = await page.evaluate(() => window.__gsfpv.session.hud().throttlePct);
    } while (!throttle && Date.now() < deadline);
    assert.ok(throttle > 0, 'Expected throttle response after arming');
    await verify();
  } finally { await page.keyboard.up('Space'); }
  console.log(JSON.stringify({before,after: await readout.getAttribute('data-readout'),sameCanvasAfterDetach:true,pauseClick:true,keyboardResume:true,visiblePixelChange:true}));
} catch (error) {
  console.error(await page.evaluate(()=>({url:location.href,hook:window.__gsfpv?.status,mode:window.__gsfpv?.controls?.flyingMode?.(),body:document.body.innerText.slice(-2400)})));
  throw error;
} finally { await context.close(); }
