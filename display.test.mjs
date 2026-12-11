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
