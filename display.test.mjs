import test from 'node:test';
import assert from 'node:assert/strict';
import { Display } from './display.mjs';

test('publish, clip, blink, staged clear and release', () => {
  const d = new Display(3, 2);
  d.apply([3, 0, 2, 64, 65, 66]);
  assert.deepEqual([...d.visible], [32,32,32,32,32,32]);
  d.apply([4]);
  assert.deepEqual([...d.visible], [32,32,321,32,32,32]);
  d.apply([2]);
  assert.equal(d.visible[2], 321);
  d.apply([4]);
  assert.equal(d.visible[2], 32);
  d.apply([3, 1, 0, 0, 70, 0, 71]);
  d.apply([4]);
  assert.deepEqual([...d.visible], [32,32,32,70,32,32]);
  d.apply([1]);
  assert.ok(d.visible.every(c => c === 32));
});

import { defaults, validateLayout, visibleFields } from './osd/layout.mjs';
import { drawInstruments } from './osd/instruments.mjs';

test('layout visibility, shared position and real glyph rows', () => {
  const d = new Display();
  const layout = defaults();
  layout.elements.MAIN_BATT_VOLTAGE.x = 4;
  layout.elements.FLYMODE.visible[1] = false;
  function paint(mode, timeS, throttlePct) {
    drawInstruments({accept: p=>d.apply(p)}, {mode, timeS, throttlePct, volts: 12.6},layout);
  }
  function cells(x,y,w) {
    const start = x + y*30;
    return String.fromCharCode(...d.visible.slice(start,start+w).map(cell=>cell&255));
  }
  paint('ANGLE', 9.8, 4);
  assert.equal(cells(4,1,6),'\x9012.6\x06');
  assert.equal(cells(25,1,4),'ANGL');
  assert.equal(cells(1,14,4),'\x04  4');
  assert.equal(cells(23,14,6),'\x9b00:09');
  layout.activeProfile = 2;
  paint('ACRO', 601, 100);
  assert.equal(cells(4,1,6),'\x9012.6\x06');
  assert.equal(cells(25,1,4),'    ');
  assert.equal(cells(1,14,4),'\x04100');
  assert.equal(cells(23,14,6),'\x9b10:01');
  assert.ok(d.visible[23+14*30]&256);
  layout.activeProfile = 3;
  paint('HORIZON', 3599, 58);
  assert.equal(cells(25,1,4),'HOR ');
  assert.equal(cells(23,14,6),'\x9b59:59');
});

test('reject invalid layouts and preserve validated snapshot isolation', () => {
  const a = defaults();
  const b = validateLayout(a);
  a.elements.TIMER_1.visible.fill(false);
  assert.equal(visibleFields(b,1).length,4);
  assert.equal(visibleFields(a,1).length,3);
  assert.throws(()=>validateLayout({...b,activeProfile:4}));
  assert.throws(()=>validateLayout({...b,version:5}));
  for (const bad of [{x:25},{y:-1},{y:16},{x:1.5},{visible:[true,false,1]}]) {
    const layout = defaults();
    Object.assign(layout.elements.TIMER_1,bad);
    assert.throws(()=>validateLayout(layout));
  }
});

import { readFileSync } from 'node:fs';
import { defaultFont } from './osd/default-font.mjs';

test('embedded font exactly reproduces the reference text', () => {
  assert.equal(defaultFont(),readFileSync('assets/default.mcm','utf8').trim());
});

test('legacy profiles upgrade without adding visible fields or moving existing ones', () => {
  const layout = defaults();
  assert.deepEqual([1,2,3].map(n=>visibleFields(layout,n).length), [4,13,4]);
  const legacy = {...layout, version:1, activeProfile:2, elements:{}};
  for (const {id} of visibleFields(layout,1)) legacy.elements[id] = layout.elements[id];
  legacy.elements.TIMER_1 = {x:7,y:8,visible:[true,false,true]};
  const upgraded = validateLayout(legacy);
  assert.equal(upgraded.version,4);
  assert.equal(upgraded.activeProfile,2);
  assert.deepEqual(upgraded.elements.TIMER_1,legacy.elements.TIMER_1);
  assert.deepEqual([1,2,3].map(n=>visibleFields(upgraded,n).length), [4,3,4]);
  delete legacy.elements.FLYMODE;
  assert.throws(()=>validateLayout(legacy));
});

test('v2 keeps its exact twelve fields and does not enable new warnings',()=>{
  const {elements,format} = defaults();
  delete elements.WARNINGS;
  const next = validateLayout({version:2,activeProfile:2,elements,format});
  assert.equal(visibleFields(next,2).length,12);
  assert.deepEqual(next.elements.WARNINGS.visible,[false,false,false]);
  for (const key in elements) assert.deepEqual(next.elements[key],elements[key]);
  for (const bad of [{units:3},{capacity:20001},{altitude:-1},{warnings:{}},
    {timers:[]},{timers:[{src:0,precision:0,alarm:256},next.settings.timers[1]]}]) {
    assert.throws(()=>validateLayout({...next,settings:{...next.settings,...bad}}));
  }
  next.settings.timers[0].precision=1;
  assert.throws(()=>validateLayout(next),/Timer 1/);
});

test('armed alarms, individual timer thresholds, warning priority and missing inputs',()=>{
  const layout=defaults();
  layout.activeProfile=2;
  const s=layout.settings;
  const t={mode:'ANGLE',timeS:599.999,volts:10.4,cells:3,usedMah:2200,altitudeM:100,
    armed:false,throttlePct:0,armedTimeS:600};
  const rows={};
  function paint() {
    for (const key of Object.keys(rows)) delete rows[key];
    drawInstruments({accept:([op,y,x,attr,...bytes])=>{
      if (op!==3) return;
      const id=Object.keys(layout.elements).find(id=>layout.elements[id].x===x && layout.elements[id].y===y);
      rows[id]={text:String.fromCharCode(...bytes),blink:attr===64};
    }},t,layout);
  }
  paint();
  assert.equal(rows.TIMER_1.blink,false);
  assert.equal(rows.TIMER_2.blink,true);
  assert.equal(rows.MAH_DRAWN.blink,true);
  assert.equal(rows.ALTITUDE.blink,false);
  assert.equal(rows.WARNINGS,undefined);
  t.armed=true;
  t.timeS=600;
  s.timers[1].alarm=0;
  paint();
  assert.equal(rows.TIMER_1.blink,true);
  assert.equal(rows.TIMER_2.blink,false);
  assert.equal(rows.ALTITUDE.blink,true);
  assert.deepEqual(rows.WARNINGS,{text:'OVER CAP',blink:true});
  assert.deepEqual(s.warnings,{low:false,critical:false,capacity:true});
  s.warnings.low=s.warnings.critical=true;
  t.batteryState='low';
  paint();
  assert.equal(rows.WARNINGS.text,'LOW BATTERY');
  assert.ok(rows.MAIN_BATT_VOLTAGE.blink);
  t.batteryState='critical';
  paint();
  assert.equal(rows.WARNINGS.text,' LAND NOW');
  s.warnings.critical=false;
  paint();
  assert.equal(rows.WARNINGS.text,'OVER CAP');
  s.capacity=0;
  paint();
  assert.equal(rows.WARNINGS,undefined);
  assert.equal(rows.MAH_DRAWN.blink,false);
  t.batteryState=undefined;
  t.volts=8;
  t.altitudeM=30.49;
  s.units=0;
  paint();
  assert.ok(rows.ALTITUDE.blink);
  assert.equal(rows.MAIN_BATT_VOLTAGE.blink,false);
  t.altitudeM=30.47;
  paint();
  assert.equal(rows.ALTITUDE.blink,false);
});

import { switchFormat, grid, intersects } from './osd/layout.mjs';
import { packFont, fontText, validateFont } from './osd/fonts.mjs';

test('v3 migration and independent positions for every grid',()=>{
  const {settings,format,elements}=defaults();
  const v3={version:3,settings,format,elements,activeProfile:2};
  const layout=validateLayout(v3);
  assert.equal(layout.font,'default');
  assert.deepEqual(layout.elements,elements);
  for (const name of ['NTSC','HD','AUTO','PAL']) {
    const next=validateLayout(switchFormat(layout,name));
    const visible=visibleFields(next,2);
    for (const f of visible) {
      assert.ok(f.x+f.width<=grid(name).columns && f.y<grid(name).rows);
      assert.ok(!visible.some(g=>g!==f && intersects(f,g)),name+' overlap '+f.id);
    }
  }
  const hd=switchFormat(layout,'HD');
  Object.assign(hd.elements.TIMER_1,{x:47,y:19});
  const ntsc=switchFormat(hd,'NTSC');
  ntsc.settings.timers[0].precision=1;
  ntsc.elements.TIMER_1.x=18;
  const restored=validateLayout(switchFormat(ntsc,'HD'));
  assert.equal(restored.elements.TIMER_1.x,44);
  assert.equal(restored.elements.TIMER_1.y,19);
  assert.equal(switchFormat(restored,'NTSC').elements.TIMER_1.x,18);
  assert.throws(()=>validateLayout({...layout,format:'other'}));
  assert.throws(()=>validateLayout({...layout,positions:{HD:{}}}));
  assert.throws(()=>validateLayout({...layout,font:'__proto__'}));
});

test('custom fonts travel with JSON layouts and malformed imports are rejected',()=>{
  const source=fontText('vision');
  const layout=defaults();
  layout.font=packFont(source);
  const restored=validateLayout(JSON.parse(JSON.stringify(layout)));
  assert.equal(fontText(restored.font),source);
  assert.throws(()=>packFont(source.slice(0,-3)));
  assert.throws(()=>packFont(source.replace('MAX7456','OTHER')));
  assert.throws(()=>validateFont(layout.font.slice(0,-1)));
  assert.throws(()=>validateFont('constructor'));
});
