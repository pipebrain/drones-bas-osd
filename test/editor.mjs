import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { fontText, packFont, fontNames } from '../osd/fonts.mjs';
import { defaults, fields, storageKey } from '../osd/layout.mjs';

const live = process.env.FLIGHT_URL;
const smoke = live && process.env.LIVE_SMOKE === '1';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,
  channel: live ? 'chromium' : undefined,
  args:['--enable-unsafe-swiftshader']});
const page = await browser.newPage({viewport:{width:1120,height:760}});
// Stock flight can open its software-rendering notice above the pause menu.
// Acknowledge it normally, leaving the simulator's warning preferences intact.
await page.addLocatorHandler(page.locator('[data-action="gpu-hint-ok"]'), button => button.click());
if (process.env.CI) page.setDefaultTimeout(90000);

const errors = [];
page.on('pageerror',e => errors.push(e.message));
const editor = page.locator('osd-editor');
const open = async () => {
  console.log('Opening the editor');
  await page.locator('#drones-bas-osd-edit').click();
  await editor.locator('#stage').waitFor();
  assert.ok(await editor.locator('canvas').evaluate(c=>c===window.dronesBasOsd.canvas));
};
const saved = () => page.evaluate(key=>JSON.parse(localStorage.getItem(key)), storageKey);
const at = async (x,y) => {
  assert.equal(await editor.locator('#x').inputValue(),String(x));
  assert.equal(await editor.locator('#y').inputValue(),String(y));
};
const ink = (x,y,w) => page.evaluate(([x,y,w])=>{
  const ctx = window.dronesBasOsd.canvas.getContext('2d');
  return ctx.getImageData(x*12,y*18,w*12,18).data.some(c=>c);
},[x,y,w]);
async function checkDisplay() {
  const el=id=>editor.locator('#'+id);
  const size=async(w,h)=>{
    assert.deepEqual(await page.evaluate(()=>[window.dronesBasOsd.canvas.width,window.dronesBasOsd.canvas.height]),[w,h]);
    assert.ok(await editor.locator('canvas').evaluate(c=>c===window.original));
  };
  await page.evaluate(()=>window.original=window.dronesBasOsd.canvas);
  const shot=async name=>{
    if (process.env.DISPLAY_SHOTS) await page.screenshot({path:process.env.DISPLAY_SHOTS+'/'+name+'.png'});
  };
  await el('displayButton').click();
  await el('format').selectOption('NTSC');
  await size(360,234);
  await el('format').selectOption('AUTO');
  await size(360,288);
  await el('format').selectOption('HD');
  await size(636,360);
  await el('undo').click();
  await size(360,288);
  await el('redo').click();
  await size(636,360);
  await el('browse').click();
  assert.equal(await editor.locator('[data-glyph]').count(),256);
  await editor.locator('[data-glyph="144"]').click();
  await page.keyboard.press('ArrowRight');
  assert.match(await el('glyphCode').textContent(),/0x91/);
  for (const name of Object.keys(fontNames)) {
    await el('font').selectOption(name);
    await size(...(name==='FBsmallone'?[424,240]:[636,360]));
    assert.equal(await editor.locator('#atlas svg').count(),256);
  }
  await el('font').selectOption('bold');
  await shot('glyphs');
  await page.keyboard.press('Escape');
  await el('stage').waitFor();
  await editor.locator('[data-preview="2"]').click();
  await shot('hd');
  const file=text=>el('fontFile').setInputFiles({name:'sample.mcm',mimeType:'text/plain',buffer:Buffer.from(text)});
  await file('MAX7456');
  await el('message').filter({hasText:/complete/}).waitFor();
  assert.equal(await el('font').inputValue(),'bold');
  await file(fontText('clarity'));
  await el('message').filter({hasText:/Font loaded/}).waitFor();
  assert.equal(await el('font').inputValue(),'custom');
  const download = page.waitForEvent('download');
  await el('saveFont').click();
  assert.equal(await readFile(await (await download).path(),'utf8'),fontText('clarity'));
  await el('elementsButton').click();
  const rect=await el('stage').boundingBox();
  const move=(x,y)=>page.mouse.move(rect.x+(x+0.5)*rect.width/53,rect.y+(y+0.5)*rect.height/20);
  await move(1,1);
  await page.mouse.down();
  await move(52,19);
  await page.mouse.up();
  await at(47,19);
  await el('save').click();
  assert.equal((await saved()).font,packFont(fontText('clarity')));
  await page.reload({waitUntil:'domcontentloaded',timeout:90000});
  await pause();
  await at(47,19);
  assert.ok(await ink(47,19,6));
  await el('displayButton').click();
  assert.equal(await el('font').inputValue(),'custom');
  assert.equal(await el('format').inputValue(),'HD');
  await el('format').selectOption('PAL');
  await at(1,1);
  await el('cancel').click();
  assert.equal(await page.evaluate(()=>window.dronesBasOsd.canvas.width),636);
  await open();
  await el('reset').click();
  await el('save').click();
  assert.deepEqual(await saved(),defaults());
  await page.evaluate(key=>localStorage.removeItem(key),storageKey);
  await open();
  console.log('Passed all font presets, catalogue, custom import/export, grid changes, HD drag, reload and cancellation');
}
async function pause() {
  if (live) {
    console.log('Waiting for stock flight');
    const keyboard = page.locator('[data-action=radio-keyboard]');
    await keyboard.or(page.locator('#drones-bas-osd')).first().waitFor({timeout:120000});
    if (await keyboard.isVisible()) await keyboard.click();
    await page.locator('#drones-bas-osd').waitFor({timeout:60000});
    console.log('Pausing');
    await page.locator('[data-action=pause]').click();
  }
  await open();
}
try {
  if (!live) {
    await page.route('https://editor.test/',route=>route.fulfill({contentType:'text/html',body:`
      <div class="pause-menu"><button data-action="pause.continue">Continue</button></div>
      <script>window.__gsfpv={status:'ready',controls:{flyingMode:()=> 'angle'},
        session:{paused:true,runner:{},stats:{life:()=>({usedMah:45,airtimeS:11})},
          hud:()=>({volts:12.6,throttlePct:30,timeS:23,armed:false,altitude:7,speed:9,pitch:12,roll:-4})}};</script>
      <script src="/flight.js"></script>`}));
    await page.route('https://editor.test/flight.js',route=>route.fulfill({
      path:'dist/drones-bas-osd/instruments.js',contentType:'application/javascript'}));
  } else if (process.env.LOCAL_BUILD) {
    await page.route('**/fly/instruments.js',r=>r.fulfill({
      path:'dist/drones-bas-osd/instruments.js',contentType:'application/javascript'}));
  }
  await page.goto(live || 'https://editor.test/',{waitUntil:'domcontentloaded',timeout:90000});
  await pause();
  if (live) await page.waitForFunction(()=>document.querySelector('osd-editor').shadowRoot
    .querySelector('#stage').style.backgroundImage.includes('data:image/jpeg'));
  assert.equal(await saved(),null);
  if (smoke) {
    // The complete interaction suite already ran on the bundle before deploy.
    // Confirm that the public host loads and retains its position across navigation.
    await page.keyboard.press('ArrowDown');
    await at(1,2);
    console.log('Saving a moved battery indicator');
    await editor.locator('#save').click();
    assert.equal((await saved()).elements.MAIN_BATT_VOLTAGE.y,2);
    console.log('Reloading flight');
    await page.reload({waitUntil:'domcontentloaded',timeout:90000});
    await pause();
    await at(1,2);
    assert.ok(await ink(1,2,6));
    assert.equal(await ink(1,1,6),false);
    console.log('Verified restored position on the live canvas');
  } else {
    await checkDisplay();
    const stage = editor.locator('#stage');
    const rect = await stage.boundingBox();
    function move(x,y) {return page.mouse.move(rect.x+(x+0.5)*rect.width/30,rect.y+(y+0.5)*rect.height/16);}
    await move(3,1);
    await page.mouse.down();
    await move(10,5);
    await page.mouse.up();
    await at(8,5);
    await page.keyboard.press('ArrowRight');
    await at(9,5);
    await editor.locator('#undo').click();
    await at(8,5);
    await editor.locator('#undo').click();
    await at(1,1);
    await editor.locator('#redo').click();
    await at(8,5);
    await editor.locator('#x').fill('12');
    await editor.locator('#x').press('Tab');
    await at(12,5);
    await editor.getByLabel('Flight mode profile 2').uncheck();
    await editor.locator('[data-preview="2"]').click();
    assert.equal(await ink(25,1,4),false);
    assert.equal(await editor.locator('#active').inputValue(),'1');
    await editor.locator('#cancel').click();
    assert.equal(await saved(),null);
    assert.ok(await ink(1,1,6));
    await open();
    await editor.locator('#active').selectOption('2');
    assert.equal(await editor.locator('[data-select]').count(),13);
    for (const field of fields.filter(f=>!f.original)) {
      const armed = field.id==='DISARMED' && await page.evaluate(()=>window.__gsfpv.session.hud().armed);
      assert.equal(await ink(field.x,field.y,field.width),field.id!=='WARNINGS' && !armed,field.id);
    }
    await editor.getByLabel('Flight mode profile 2').uncheck();
    await editor.locator('[data-select="MAIN_BATT_VOLTAGE"]').click();
    await page.keyboard.press('ArrowDown');
    await at(1,2);
    await editor.locator('#settingsButton').click();
    await editor.locator('#units').selectOption('0');
    assert.equal(await editor.locator('#altUnit').textContent(),'ft');
    await editor.locator('#precision0').selectOption('1');
    await at(21,14);
    assert.ok(await ink(29,14,1));
    await editor.locator('#undo').click();
    await at(23,14);
    await editor.locator('#redo').click();
    await at(21,14);
    await editor.locator('#source1').selectOption('2');
    await editor.locator('#precision1').selectOption('2');
    await at(22,13);
    for (const [field,value] of [['alarm0','0'],['alarm1','15'],['capacity','150'],['altitude','250']]) {
      const input = editor.locator('#'+field);
      await input.fill(value);
      await input.press('Tab');
    }
    await editor.locator('#showWarnings').uncheck();
    assert.ok(await editor.locator('#warn-critical').isDisabled());
    assert.ok(await editor.locator('#warn-low').isDisabled());
    if (process.env.OSD_SCREENSHOT) {
      await editor.locator('#units').scrollIntoViewIfNeeded();
      await page.screenshot({path:process.env.OSD_SCREENSHOT});
    }
    await editor.locator('#elementsButton').click();
    assert.equal(await editor.getByLabel('Warnings profile 2').isChecked(),false);
    await editor.locator('[data-select="MAIN_BATT_VOLTAGE"]').click();
    const download = page.waitForEvent('download');
    await editor.locator('#export').click();
    const contents = await readFile(await (await download).path());
    const expected = defaults();
    expected.activeProfile=2;
    expected.elements.FLYMODE.visible[1]=false;
    expected.elements.MAIN_BATT_VOLTAGE.y=2;
    expected.settings.units=0;
    expected.settings.altitude=250;
    expected.settings.capacity=150;
    expected.settings.timers=[{src:0,precision:1,alarm:0},{src:2,precision:2,alarm:15}];
    expected.elements.WARNINGS.visible[1]=false;
    expected.elements.TIMER_1.x=21;
    expected.elements.TIMER_2.x=22;
    assert.deepEqual(JSON.parse(contents),expected);
    await editor.locator('#reset').click();
    await at(1,1);
    const file = buffer=>editor.locator('#file').setInputFiles({name:'layout.json', mimeType:'application/json', buffer});
    await file(Buffer.from('{"version":10}'));
    await editor.getByText(/Expected a version/).waitFor();
    await at(1,1);
    await file(contents);
    await editor.getByText(/Imported/).waitFor();
    await at(1,2);
    await editor.locator('#save').click();
    assert.deepEqual(await saved(),expected);
    assert.equal(await ink(25,1,4),false);
    assert.ok(await ink(1,2,6));
    await page.reload({waitUntil:'domcontentloaded',timeout:90000});
    await pause();
    await at(1,2);
    assert.ok(await ink(1,2,6));
    assert.equal(await ink(25,1,4),false);
    assert.equal(await editor.locator('#active').inputValue(),'2');
    assert.deepEqual(await saved(),expected);
    await editor.locator('#settingsButton').click();
    assert.equal(await editor.locator('#precision0').inputValue(),'1');
    assert.equal(await editor.locator('#source1').inputValue(),'2');
    assert.equal(await editor.locator('#capacity').inputValue(),'150');
    await editor.locator('#elementsButton').click();
    await editor.locator('[data-preview="1"]').click();
    assert.ok(await ink(25,1,4));
    await page.keyboard.press('Escape');
    await editor.waitFor({state:'detached'});
    assert.ok(await page.evaluate(()=>window.__gsfpv.session.paused));
    assert.equal(await ink(25,1,4),false);
    await open();
    await editor.locator('#reset').click();
    await editor.locator('#save').click();
    assert.deepEqual(await saved(),defaults());
    assert.ok(await ink(25,1,4));
    if (live) {
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!window.__gsfpv.session.paused);
      await page.locator('#drones-bas-osd-edit').waitFor({state:'detached'});
    } else {
      await open();
      await editor.locator('#x').fill('18');
      await editor.locator('#x').press('Tab');
      await page.evaluate(()=>window.dronesBasOsd.setImmersive(true));
      await editor.waitFor({state:'detached'});
      assert.ok(await ink(1,1,6));
      await page.evaluate(()=>window.dronesBasOsd.setImmersive(false));
      await page.setViewportSize({width:390,height:844});
      await open();
      assert.ok(await editor.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
      await editor.locator('#displayButton').click();
      await editor.locator('#browse').click();
      assert.ok(await editor.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
      await editor.locator('#settingsButton').click();
      assert.ok(await editor.locator('#stage').isVisible());
      assert.ok(await editor.locator('#settings').evaluate(el=>el.scrollWidth<=el.clientWidth));
      await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('denied')};});
      await editor.locator('#save').click();
      await editor.getByText(/storage unavailable/).waitFor();
      await editor.locator('#cancel').click();
    }
    console.log('Passed editor drag, nudge, undo/redo, profiles, units, timers, alarms, cancel, export/import, save, reload and reset', live || 'local');
  }
  assert.deepEqual(errors,[]);
} catch(e) {
  console.error(errors,await page.evaluate(()=>document.body.innerText.slice(-350)));
  throw e;
} finally {await browser.close();}
