// Run: node --test scripts/trace.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const { pointerSensor } = await import('../assets/js/trace.js');

test('a still pointer reads zero', () => {
  const sense = pointerSensor();
  for (let t = 0; t < 200; t += 16) assert.deepEqual(sense(t, 50, 80), [0, 0]);
});

test('a sideways jerk shows on x only, then settles at a steady speed', () => {
  const sense = pointerSensor();
  sense(0, 0, 0);
  const [x, y] = sense(16, 40, 0);
  assert.ok(x > 10000);
  assert.equal(y, 0);
  let last;
  for (let i = 2; i < 40; i += 1) last = sense(i * 16, i * 40, 0);
  assert.ok(Math.abs(last[0]) < 1);
});

test('a jump after a pause, or a repeated timestamp, reads zero', () => {
  const sense = pointerSensor();
  sense(0, 0, 0);
  assert.deepEqual(sense(5000, 900, 900), [0, 0]);
  assert.deepEqual(sense(5000, 100, 100), [0, 0]);
});
