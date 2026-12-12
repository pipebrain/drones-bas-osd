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
    return String.fromCharCode(...d.visible.slice(start,start+w));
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
  assert.throws(()=>validateLayout({...b,version:3}));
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
  assert.deepEqual([1,2,3].map(n=>visibleFields(layout,n).length), [4,12,4]);
  const legacy = {...layout, version:1, activeProfile:2, elements:{}};
  for (const {id} of visibleFields(layout,1)) legacy.elements[id] = layout.elements[id];
  legacy.elements.TIMER_1 = {x:7,y:8,visible:[true,false,true]};
  const upgraded = validateLayout(legacy);
  assert.equal(upgraded.version,2);
  assert.equal(upgraded.activeProfile,2);
  assert.deepEqual(upgraded.elements.TIMER_1,legacy.elements.TIMER_1);
  assert.deepEqual([1,2,3].map(n=>visibleFields(upgraded,n).length), [4,3,4]);
  delete legacy.elements.FLYMODE;
  assert.throws(()=>validateLayout(legacy));
});
